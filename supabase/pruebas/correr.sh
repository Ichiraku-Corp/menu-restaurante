#!/bin/bash
# Crea una base vacía, instala todo el esquema y corre las pruebas.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres supabase/pruebas/correr.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${PRUEBAS_DB:-ichiraku_pruebas}
psql -d postgres -qc "drop database if exists $DB" -c "create database $DB"
# Las pruebas usan PIN equivocados a propósito: en esta base el freno de PIN se sube (99-pin-freno.sql prueba el de verdad)
psql -d postgres -qc "alter database $DB set ichiraku.pin_freno = '100000'"
# Igual el tope de PIN equivocados seguidos por persona (99-arr-seguridad.sql prueba el de verdad)
psql -d postgres -qc "alter database $DB set ichiraku.pin_tope = '100000'"
run() { psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$1" > /tmp/prueba-$$.log 2>&1 || { cat /tmp/prueba-$$.log; echo "ERROR en $1"; exit 1; }; }
run pruebas/00-entorno.sql
for f in schema seed gestion pos servicio asistencia avisos datos whatsapp sinred auditoria correo inicio reportes facturas inventario promos alertas nomina meta contador opiniones camaras misiones misiones-elegidas logros drops trueques carnet nex-cierre; do run "$f.sql"; done
# Aplicar el esquema dos veces debe funcionar igual (así se actualiza producción)
for f in gestion pos servicio asistencia avisos datos whatsapp sinred auditoria correo inicio reportes facturas inventario promos alertas nomina meta contador opiniones camaras misiones misiones-elegidas logros drops trueques carnet nex-cierre; do run "$f.sql"; done
for t in pruebas/[1-9]*.sql; do
  echo "== $t"
  psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$t" 2>&1 | grep -E "ok:|FALLÓ|ERROR|PASARON" | sed 's/^.*NOTICE: *//'
  [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "ERROR en $t"; exit 1; }
done
# Dos cajas cobrando a la vez (necesita dos conexiones al mismo tiempo; va al final porque deja pedidos y un turno en la base)
echo "== pruebas/concurrencia.sh"
pruebas/concurrencia.sh "$DB" || { echo "ERROR en pruebas/concurrencia.sh"; exit 1; }
# Cambios de ingredientes desde dos tablets a la vez (también deja maids y cartas en la base)
echo "== pruebas/concurrencia-trueques.sh"
pruebas/concurrencia-trueques.sh "$DB" || { echo "ERROR en pruebas/concurrencia-trueques.sh"; exit 1; }
