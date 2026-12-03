#!/bin/bash
# Verifica el parche en local: base como producción después del 3/12 (claude/ventas-mesa, dos pasadas) + aplicar.sql ==
# base nueva (claude/arreglos-3dic), en funciones (cuerpo, permisos) y esquema (columnas, RLS, disparadores, políticas,
# permisos, índices). Después corre sobre la base parchada las pruebas de los arreglos. Uso: bash verificar.sh
set -uo pipefail
S=/tmp/claude-0/-home-user-menu-restaurante/8fb87145-0a34-5955-a37d-9404c29a3cba/scratchpad
V=$S/arreglos-3dic-parche
NUEVO=$S/wt-arr3/supabase
export PGHOST=/var/lib/postgresql/pgtest PGPORT=5499 PGUSER=postgres PGTZ=UTC
LISTA="schema seed gestion pos servicio asistencia avisos datos whatsapp sinred auditoria correo inicio reportes facturas promos alertas nomina meta contador opiniones camaras misiones misiones-elegidas"
armar() {  # armar <base> <carpeta supabase>
  psql -d postgres -qc "drop database if exists $1" -c "create database $1" || return 1
  psql -d postgres -qc "alter database $1 set ichiraku.pin_freno = '100000'" -c "alter database $1 set ichiraku.pin_tope = '100000'"
  (cd "$2" && psql -d "$1" -v ON_ERROR_STOP=1 -q -f pruebas/00-entorno.sql > /dev/null 2>&1) || { echo "falló 00-entorno en $1"; return 1; }
  for f in $LISTA ${LISTA#schema seed }; do
    (cd "$2" && psql -d "$1" -v ON_ERROR_STOP=1 -q -f "$f.sql" > $V/armar-$1.log 2>&1) || { echo "falló $f.sql en $1"; tail -5 $V/armar-$1.log; return 1; }
  done
}
armar a3_viejo $V/arbol-viejo/supabase || exit 1
psql -d a3_viejo -v ON_ERROR_STOP=1 -q -f $V/aplicar.sql > $V/aplicar-local.log 2>&1 || { echo "FALLÓ el parche en local:"; tail -15 $V/aplicar-local.log; exit 1; }
echo "parche aplicado en local"
psql -d a3_viejo -v ON_ERROR_STOP=1 -q -f $V/aplicar.sql > $V/aplicar-local2.log 2>&1 && echo "y se puede volver a correr sin error" || { echo "OJO: la segunda pasada del parche falla:"; tail -5 $V/aplicar-local2.log; }
armar a3_nuevo $NUEVO || exit 1
for b in a3_viejo a3_nuevo; do
  psql -d $b -At -f $S/huella-funciones.sql > $V/huella-func-$b.txt
  psql -d $b -At -f $S/huella-esquema.sql > $V/huella-esq-$b.txt
done
echo "== diferencias en funciones (parchada vs nueva):"; diff $V/huella-func-a3_viejo.txt $V/huella-func-a3_nuevo.txt && echo "ninguna"
echo "== diferencias en el esquema (parchada vs nueva):"; diff $V/huella-esq-a3_viejo.txt $V/huella-esq-a3_nuevo.txt && echo "ninguna"
echo "== pruebas de los arreglos sobre la base parchada:"
cd $NUEVO
psql -d a3_viejo -v ON_ERROR_STOP=1 -q -f pruebas/10-caja.sql > /dev/null 2>&1 || echo "(10-caja.sql dio error en la base parchada)"
for t in pruebas/99-arr-3dic-dinero.sql pruebas/99-arr-3dic-personal.sql pruebas/99-ventas-mesa.sql pruebas/99-mis-ventas.sql pruebas/99-misiones.sql pruebas/40-asistencia.sql; do
  echo "-- $t"; psql -d a3_viejo -v ON_ERROR_STOP=1 -q -f $t 2>&1 | grep -E "FALLÓ|ERROR|PASARON" | sed 's/^.*NOTICE: *//' | tail -3
done
