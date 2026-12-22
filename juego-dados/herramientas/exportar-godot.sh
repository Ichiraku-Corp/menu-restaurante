#!/bin/bash
# Exporta la versión de Godot para la web (un solo hilo) y deja también los archivos comprimidos.
# uso: exportar-godot.sh <ejecutable de Godot 4.6> <carpeta de salida>
set -e
G="$1"; OUT="$2"
cd "$(dirname "$0")/../godot"
rm -rf "$OUT"; mkdir -p "$OUT"
"$G" --headless --path . --import > /dev/null 2>&1 || true
"$G" --headless --path . --export-release "Web" "$OUT/index.html" 2>&1 | grep -i -E "error|fail" || true
cd "$OUT"
for f in index.wasm index.js index.pck index.html; do gzip -9 -k -f "$f"; done
ls -la
