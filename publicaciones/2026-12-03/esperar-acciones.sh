#!/bin/bash
# Espera a que terminen las acciones de GitHub de un commit y dice cómo salieron. Uso: bash esperar-acciones.sh <sha completo>
SHA=$1
for i in $(seq 1 120); do
  r=$(gh api "repos/Ichiraku-Corp/menu-restaurante/actions/runs?per_page=30" 2>/dev/null | python3 -I -c '
import json, sys
sha = sys.argv[1]
runs = [r for r in json.load(sys.stdin).get("workflow_runs", []) if r.get("head_sha") == sha]
if not runs: print("NADA"); sys.exit()
for r in runs: print(r["name"] + "\t" + r["status"] + "\t" + str(r.get("conclusion")))
' "$SHA")
  if [ "$r" != "NADA" ] && ! echo "$r" | grep -q -v "	completed	"; then echo "$r"; exit 0; fi
  sleep 30
done
echo "Se acabó la espera:"; echo "$r"; exit 1
