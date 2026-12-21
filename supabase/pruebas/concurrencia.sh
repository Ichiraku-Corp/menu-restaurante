#!/bin/bash
# Dos cajas cobrando a la vez (auditoría del 17/12, para el evento del 19/12): lo que solo se ve con dos conexiones al
# mismo tiempo. La primera caja deja su cobro a medio hacer (transacción abierta 6 segundos) y la segunda cobra en ese rato.
#   1) Binance/PayPal: una transferencia recibida comprueba un solo cobro, aunque las dos cajas la busquen a la vez.
#   2) «A cuenta»: dos cajas cargando a la misma persona no pasan juntas su tope.
# Deja pedidos y un turno en la base de pruebas: corre al final de correr.sh. Uso: concurrencia.sh <base>
set -uo pipefail
DB=$1
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fallas=0
ok() { if [ "$1" = "t" ]; then echo "ok: $2"; else echo "FALLÓ: $2"; fallas=$((fallas + 1)); fi; }
sql() { psql -d "$DB" -v ON_ERROR_STOP=1 -qAt "$@"; }
# Un archivo de SQL de la tablet de pruebas (rol authenticated con el correo de una tablet de sala)
tablet() {
  { echo "set role authenticated;"
    echo "select set_config('request.jwt.claims', '{\"role\":\"authenticated\",\"email\":\"tablet@prueba.test\"}', false) \\g /dev/null"
    cat; } > "$1"
}

# ---------------------------------------------------------------- Preparación (queda guardada: la ven las dos conexiones)
cat > "$T/prep.sql" <<'EOF'
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato \gset
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 50, 0) \g /dev/null
select public.pos_open(:mesera, '2222', null, 'Dos cajas 1') as o1 \gset
select public.pos_open(:mesera, '2222', null, 'Dos cajas 2') as o2 \gset
select public.pos_open(:mesera, '2222', null, 'Dos cajas 3') as o3 \gset
select public.pos_open(:mesera, '2222', null, 'Dos cajas 4') as o4 \gset
select public.pos_add(:mesera, '2222', o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))
  from unnest(array[:o1, :o2, :o3, :o4]::bigint[]) o \g /dev/null
select public.pos_send(:mesera, '2222', o) from unnest(array[:o1, :o2, :o3, :o4]::bigint[]) o \g /dev/null
select (public.pos_order(:o1) -> 'totals' ->> 'total')::numeric as t \gset
reset role;
-- Lo que dejaron otras pruebas no se mezcla: cobros de Binance/PayPal por comprobar y transferencias sin usar
update public.pos_payments set verified_at = now(), verified_how = 'manual: prueba' where method in ('binance', 'paypal') and incoming_id is null and verified_at is null;
update public.pos_incoming set ignored = true, ignored_by = 'prueba' where payment_id is null and not ignored;
-- Llega una sola transferencia del monto de las cuentas 3 y 4 (dos clientes pagan lo mismo por Binance)
insert into public.pos_incoming (source, tx_id, amount, currency, payer, received_at)
values ('binance', 'DOS-CAJAS-' || extract(epoch from now())::bigint, :t, 'USDT', 'Prueba', now()) returning id as x \gset
-- Tope de la compañera: alcanza para un consumo de la cuenta, no para dos
update public.employees set tab_limit = public.pos_tab_comidas(:mesera) + :t * 1.5 where id = :mesera;
select :caja, :mesera, :o1, :o2, :o3, :o4, :x, :t, public.pos_tab_comidas(:mesera);
EOF
read -r CAJA MESERA O1 O2 O3 O4 X TOT C0 < <(sql -F ' ' -f "$T/prep.sql" | tail -1)
if [ -z "${C0:-}" ]; then echo "FALLÓ: no se pudo preparar la prueba de dos cajas"; exit 1; fi
ok "$(sql -c "select payment_id is null from public.pos_incoming where id = $X")" "preparación: la transferencia todavía no se usó"

# ---------------------------------------------------------------- 1) Dos cobros por Binance del mismo monto, a la vez
# La caja 1 cobra la cuenta 3 (su cobro se comprueba con la transferencia que ya llegó) y, mientras termina, la caja 2
# cobra la cuenta 4 por el mismo monto. Antes la caja 2 esperaba a la 1 y después usaba la misma transferencia.
tablet "$T/a1.sql" <<EOF
begin;
select public.pos_pay($CAJA, '1111', $O3, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', $TOT, 'device', 'Caja')), 'REF') \\g /dev/null
select pg_sleep(6);
commit;
EOF
tablet "$T/b1.sql" <<EOF
select public.pos_pay($CAJA, '1111', $O4, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', $TOT, 'device', 'Caja 2')), 'REF') \\g /dev/null
EOF
sql -f "$T/a1.sql" > "$T/a1.out" 2>&1 &
A1=$!
sleep 1
t0=$(date +%s%N)
sql -f "$T/b1.sql" > "$T/b1.out" 2>&1; RB1=$?
t1=$(date +%s%N)
wait "$A1"; RA1=$?
ok "$([ "$RA1" = 0 ] && echo t || echo f)" "1) la caja 1 cobra la cuenta 3 por Binance ($(tr '\n' ' ' < "$T/a1.out"))"
ok "$([ "$RB1" = 0 ] && echo t || echo f)" "1) la caja 2, al mismo tiempo, cobra la cuenta 4 ($(tr '\n' ' ' < "$T/b1.out" | cut -c1-160))"
ok "$([ $(( (t1 - t0) / 1000000 )) -lt 4000 ] && echo t || echo f)" "1) sin quedarse esperando a la caja 1 ($(( (t1 - t0) / 1000000 )) ms; esperándola serían más de 5000)"
ok "$(sql -c "select count(*) = 1 and bool_and(p.order_id = $O3 and p.id = x.payment_id) from public.pos_payments p join public.pos_incoming x on x.id = p.incoming_id where x.id = $X")" \
   "1) la transferencia comprueba un solo cobro (el de la cuenta 3), el mismo que ella dice"
ok "$(sql -c "select incoming_id is null and verified_at is null from public.pos_payments where order_id = $O4 and method = 'binance'")" \
   "1) el cobro de la cuenta 4 sigue esperando su propia transferencia"
ok "$(sql -c "select public.pos_match_incoming() = 0")" "1) buscando otra vez, tampoco se usa la misma transferencia"
X2=$(sql -c "insert into public.pos_incoming (source, tx_id, amount, currency, payer, received_at) values ('binance', 'DOS-CAJAS-B-' || extract(epoch from now())::bigint, $TOT, 'USDT', 'Prueba', now()) returning id" | head -1)
sql -c "select public.pos_match_incoming()" > /dev/null
ok "$(sql -c "select incoming_id = $X2 and verified_how = 'auto' from public.pos_payments where order_id = $O4 and method = 'binance'")" \
   "1) cuando llega la transferencia del segundo cliente, se comprueba con esa"
# Y la base no deja dos cobros con la misma transferencia aunque alguien lo intente directo
ok "$(sql -c "do \$\$ begin update public.pos_payments set incoming_id = $X where order_id = $O4 and method = 'binance'; raise exception 'pasó'; exception when unique_violation then null; end \$\$; select true" 2>/dev/null | tail -1)" \
   "1) el índice único no deja anotar la misma transferencia en dos cobros"

# ---------------------------------------------------------------- 2) «A cuenta» de la misma persona en dos cajas a la vez
tablet "$T/a2.sql" <<EOF
begin;
select public.pos_pay($CAJA, '1111', $O1, jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', $TOT, 'tab_employee_id', $MESERA, 'device', 'Caja')), 'REF') \\g /dev/null
select pg_sleep(6);
commit;
EOF
tablet "$T/b2.sql" <<EOF
select public.pos_pay($CAJA, '1111', $O2, jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', $TOT, 'tab_employee_id', $MESERA, 'device', 'Caja 2')), 'REF') \\g /dev/null
EOF
sql -f "$T/a2.sql" > "$T/a2.out" 2>&1 &
A2=$!
sleep 1
sql -f "$T/b2.sql" > "$T/b2.out" 2>&1; RB2=$?
wait "$A2"; RA2=$?
ok "$([ "$RA2" = 0 ] && echo t || echo f)" "2) la primera caja carga el consumo a la cuenta de la compañera ($(tr '\n' ' ' < "$T/a2.out"))"
ok "$([ "$RB2" != 0 ] && grep -q 'su tope es' "$T/b2.out" && echo t || echo f)" "2) la segunda, al mismo tiempo, espera y ve que se pasaría del tope ($(tr '\n' ' ' < "$T/b2.out" | cut -c1-160))"
ok "$(sql -c "select abs(public.pos_tab_comidas($MESERA) - ($C0 + $TOT)) < 0.01")" "2) la deuda subió una sola vez y no pasó el tope"
ok "$(sql -c "select status = 'abierta' from public.pos_orders where id = $O2")" "2) la segunda cuenta sigue abierta para cobrarla de otra forma"

# ---------------------------------------------------------------- 3) La portada de idol: dos toques a la vez al comprar (21/12)
# Una maid toca «Comprar» dos veces (o en dos tablets): la primera compra queda a medio hacer 4 segundos y la segunda, en ese
# rato, espera su turno, ve que ya la tiene y no cobra otra vez.
MEI=$(sql -c "insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, rol_juego) values ('Mei Doble Toque', 'Maid', false, extensions.crypt('7401', extensions.gen_salt('bf')), 'maid') returning id" | head -1)
sql -c "insert into public.mis_puntos (employee_id, delta, motivo) values ($MEI, 10, 'prueba')" > /dev/null
tablet "$T/a3.sql" <<EOF
begin;
select public.pos_portada_comprar($MEI, '7401', 'accesorio:lazo', 3) ->> 'ya';
select pg_sleep(4);
commit;
EOF
tablet "$T/b3.sql" <<EOF
select public.pos_portada_comprar($MEI, '7401', 'accesorio:lazo', 3) ->> 'ya';
EOF
sql -f "$T/a3.sql" > "$T/a3.out" 2>&1 &
A3=$!
sleep 1
sql -f "$T/b3.sql" > "$T/b3.out" 2>&1; RB3=$?
wait "$A3"; RA3=$?
ok "$([ "$RA3" = 0 ] && grep -q '^false' "$T/a3.out" && echo t || echo f)" "3) el primer toque compra el lazo ($(tr '\n' ' ' < "$T/a3.out"))"
ok "$([ "$RB3" = 0 ] && grep -q '^true' "$T/b3.out" && echo t || echo f)" "3) el segundo, al mismo tiempo, espera y ve que ya lo tiene ($(tr '\n' ' ' < "$T/b3.out" | cut -c1-160))"
ok "$(sql -c "select public.mis_saldo($MEI) = 7 and (select count(*) from public.carnet_compras where employee_id = $MEI) = 1 and (select count(*) from public.mis_puntos where employee_id = $MEI and motivo = 'perfil_compra') = 1")" \
   "3) se cobró una sola vez (le quedan 7 de 10)"

if [ "$fallas" -gt 0 ]; then echo "PRUEBAS DE DOS CAJAS CON $fallas FALLAS"; exit 1; fi
echo "TODAS LAS PRUEBAS DE DOS CAJAS A LA VEZ PASARON"
