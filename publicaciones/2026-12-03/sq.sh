#!/bin/bash
# Consulta SQL en producción (API de administración de Supabase; el token lo pone el proxy). Uso: bash sq.sh "SQL"
S=/tmp/claude-0/-home-user-menu-restaurante/8fb87145-0a34-5955-a37d-9404c29a3cba/scratchpad
Q=$(mktemp "$S/q.XXXXXX.json")
python3 -I -c 'import json,sys; sys.stdout.write(json.dumps({"query": sys.argv[1]}))' "$1" > "$Q"
curl -sS -m 120 -X POST "https://api.supabase.com/v1/projects/krjryvtnzgwwhanmbdrn/database/query" \
  -H "Authorization: Bearer proxy-injected" -H "Content-Type: application/json" --data-binary @"$Q"
rm -f "$Q"
