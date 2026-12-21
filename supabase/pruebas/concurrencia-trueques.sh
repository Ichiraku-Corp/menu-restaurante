#!/bin/bash
# Cambios de ingredientes desde dos tablets a la vez (trueques.sql, Edgar 21/12): lo que solo se ve con dos conexiones al
# mismo tiempo. La primera tablet deja su llamada a medio hacer (transacción abierta 4 segundos) y la segunda llama en ese rato.
#   1) Nami acepta el mismo cambio en dos tablets: se hace una sola vez.
#   2) Mei y Luz le piden a Nami su único Huevo y Nami acepta las dos a la vez: se hace una y la otra dice que ya no lo tiene.
#   3) Mei cancela mientras Nami acepta: gana la que llegó primero y la carta queda donde debe.
# Deja maids y cartas en la base de pruebas: corre al final de correr.sh. Uso: concurrencia-trueques.sh <base>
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
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
delete from public.pos_kv where key = 'trueques';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Dos Tablets', 'Maid', false, extensions.crypt('8501', extensions.gen_salt('bf'))),
  ('Nami Dos Tablets', 'Maid', false, extensions.crypt('8502', extensions.gen_salt('bf'))),
  ('Luz Dos Tablets', 'Maid', false, extensions.crypt('8503', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Dos Tablets') mei, (select id from public.employees where name = 'Nami Dos Tablets') nami,
       (select id from public.employees where name = 'Luz Dos Tablets') luz \gset
-- 1) Mei ofrece Nori por Fideos; 2) Mei ofrece Maíz y Luz Té, las dos por el único Huevo de Nami; 3) Mei ofrece Arroz por Leche
select (public.drp_dar(:mei, 'nori', '', 'prueba', null) ->> 'id') c1, (public.drp_dar(:mei, 'maiz', '', 'prueba', null) ->> 'id') c2,
       (public.drp_dar(:luz, 'te', '', 'prueba', null) ->> 'id') c3, (public.drp_dar(:mei, 'arroz', '', 'prueba', null) ->> 'id') c4,
       public.drp_dar(:nami, 'fideos', '', 'prueba', null), public.drp_dar(:nami, 'huevo', '', 'prueba', null),
       public.drp_dar(:nami, 'leche', '', 'prueba', null) \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.drp_trueque_proponer(:mei, '8501', :c1, :nami, 'fideos') ->> 'id' t1 \gset
select public.drp_trueque_proponer(:mei, '8501', :c2, :nami, 'huevo') ->> 'id' t2 \gset
select public.drp_trueque_proponer(:luz, '8503', :c3, :nami, 'huevo') ->> 'id' t3 \gset
select public.drp_trueque_proponer(:mei, '8501', :c4, :nami, 'leche') ->> 'id' t4 \gset
select :mei, :nami, :luz, :t1, :t2, :t3, :t4, :c4;
EOF
read -r MEI NAMI LUZ T1 T2 T3 T4 C4 < <(sql -F ' ' -f "$T/prep.sql" | tail -1)
if [ -z "${C4:-}" ]; then echo "FALLÓ: no se pudo preparar la prueba de dos tablets"; exit 1; fi

# ---------------------------------------------------------------- 1) El mismo cambio aceptado en dos tablets
tablet "$T/a1.sql" <<EOF
begin;
select public.drp_trueque_aceptar($NAMI, '8502', $T1) \\g /dev/null
select pg_sleep(4);
commit;
EOF
tablet "$T/b1.sql" <<EOF
select public.drp_trueque_aceptar($NAMI, '8502', $T1) \\g /dev/null
EOF
sql -f "$T/a1.sql" > "$T/a1.out" 2>&1 &
A1=$!
sleep 1
sql -f "$T/b1.sql" > "$T/b1.out" 2>&1; RB1=$?
wait "$A1"; RA1=$?
ok "$([ "$RA1" = 0 ] && echo t || echo f)" "1) la primera tablet de Nami acepta el cambio ($(tr '\n' ' ' < "$T/a1.out"))"
ok "$([ "$RB1" != 0 ] && grep -q 'ya se hizo' "$T/b1.out" && echo t || echo f)" "1) la segunda, al mismo tiempo, espera y ve que ya se hizo ($(tr '\n' ' ' < "$T/b1.out" | cut -c1-160))"
ok "$(sql -c "select count(*) = 2 from public.drp_cartas where origen = 'trueque' and (datos ->> 'trueque')::bigint = $T1")" "1) llegaron 2 cartas (una para cada una), no 4"
ok "$(sql -c "select estado = 'aceptado' and nueva_de is not null and nueva_para is not null from public.drp_trueques where id = $T1")" "1) el cambio quedó hecho una vez"

# ---------------------------------------------------------------- 2) Dos cambios por el mismo y único Huevo, aceptados a la vez
tablet "$T/a2.sql" <<EOF
begin;
select public.drp_trueque_aceptar($NAMI, '8502', $T2) \\g /dev/null
select pg_sleep(4);
commit;
EOF
tablet "$T/b2.sql" <<EOF
select public.drp_trueque_aceptar($NAMI, '8502', $T3) \\g /dev/null
EOF
sql -f "$T/a2.sql" > "$T/a2.out" 2>&1 &
A2=$!
sleep 1
sql -f "$T/b2.sql" > "$T/b2.out" 2>&1; RB2=$?
wait "$A2"; RA2=$?
ok "$([ "$RA2" = 0 ] && echo t || echo f)" "2) Nami acepta el Maíz de Mei por su Huevo ($(tr '\n' ' ' < "$T/a2.out"))"
ok "$([ "$RB2" != 0 ] && grep -q 'Ya no tienes Huevo' "$T/b2.out" && echo t || echo f)" "2) a la vez, el Té de Luz por el mismo Huevo ya no se puede ($(tr '\n' ' ' < "$T/b2.out" | cut -c1-160))"
ok "$(sql -c "select (select estado from public.drp_trueques where id = $T2) = 'aceptado' and (select estado from public.drp_trueques where id = $T3) = 'pendiente'
              and (select count(*) from public.drp_cartas where employee_id = $NAMI and item_id = 'huevo' and estado = 'mochila') = 0
              and (select count(*) from public.drp_cartas where employee_id = $MEI and item_id = 'huevo' and estado = 'mochila') = 1
              and (select count(*) from public.drp_cartas where employee_id = $LUZ and item_id = 'huevo') = 0")" \
   "2) el Huevo se fue una sola vez (a Mei) y lo de Luz sigue esperando, sin tocar"

# ---------------------------------------------------------------- 3) Mei cancela mientras Nami acepta
tablet "$T/a3.sql" <<EOF
begin;
select public.drp_trueque_cancelar($MEI, '8501', $T4) \\g /dev/null
select pg_sleep(4);
commit;
EOF
tablet "$T/b3.sql" <<EOF
select public.drp_trueque_aceptar($NAMI, '8502', $T4) \\g /dev/null
EOF
sql -f "$T/a3.sql" > "$T/a3.out" 2>&1 &
A3=$!
sleep 1
sql -f "$T/b3.sql" > "$T/b3.out" 2>&1; RB3=$?
wait "$A3"; RA3=$?
ok "$([ "$RA3" = 0 ] && echo t || echo f)" "3) Mei cancela su propuesta ($(tr '\n' ' ' < "$T/a3.out"))"
ok "$([ "$RB3" != 0 ] && grep -q 'Mei canceló ese cambio' "$T/b3.out" && echo t || echo f)" "3) Nami, que aceptaba en ese momento, ve que Mei lo canceló ($(tr '\n' ' ' < "$T/b3.out" | cut -c1-160))"
ok "$(sql -c "select (select estado from public.drp_trueques where id = $T4) = 'cancelado' and (select estado from public.drp_cartas where id = $C4) = 'mochila'
              and (select count(*) from public.drp_cartas where employee_id = $NAMI and item_id = 'leche' and estado = 'mochila') = 1")" \
   "3) el Arroz volvió a la mochila de Mei y la Leche sigue con Nami"

if [ "$fallas" -gt 0 ]; then echo "PRUEBAS DE CAMBIOS DESDE DOS TABLETS CON $fallas FALLAS"; exit 1; fi
echo "TODAS LAS PRUEBAS DE CAMBIOS DESDE DOS TABLETS PASARON"
