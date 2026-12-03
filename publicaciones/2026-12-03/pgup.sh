#!/bin/bash
# Postgres local para las pruebas: /var/lib/postgresql/pgtest, puerto 5499, solo por socket. Uso: bash pgup.sh
D=/var/lib/postgresql/pgtest
B=/usr/lib/postgresql/16/bin
if [ ! -f "$D/PG_VERSION" ]; then
  mkdir -p "$D" && chown postgres:postgres "$D"
  su postgres -c "$B/initdb -D $D -A trust -U postgres" > /dev/null || exit 1
fi
if ! su postgres -c "$B/pg_ctl -D $D status" > /dev/null 2>&1; then
  su postgres -c "$B/pg_ctl -D $D -o \"-p 5499 -k $D -c listen_addresses=''\" -l $D/log -w start" > /dev/null || { tail -20 "$D/log"; exit 1; }
fi
echo "postgres listo en $D:5499"
