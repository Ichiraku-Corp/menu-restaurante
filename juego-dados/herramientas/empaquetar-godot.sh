#!/bin/bash
# Arma la carpeta de la versión de Godot para una página de vista previa.
# El motor va comprimido (9 MB en vez de 38) y la página lo descomprime en el teléfono. Los dos archivos
# pesados llevan la terminación .wasm porque es la que la vista previa acepta para archivos que no son texto.
# uso: empaquetar-godot.sh <carpeta exportada> <carpeta de salida>
set -e
EXP="$1"; OUT="$2"
rm -rf "$OUT"; mkdir -p "$OUT"
cp "$EXP/index.js" "$EXP/index.audio.worklet.js" "$EXP/index.audio.position.worklet.js" "$OUT/"
cp "$EXP/index.pck" "$OUT/juego.wasm"
gzip -9 -c "$EXP/index.wasm" > "$OUT/motor.wasm"
sed 's#<script src="index.js"></script>#<script>window.ARCHIVOS_DEL_JUEGO = { "index.wasm": "motor.wasm", "index.pck": "juego.wasm" };</script>\n<script src="index.js"></script>#' "$EXP/index.html" > "$OUT/index.html"
grep -c ARCHIVOS_DEL_JUEGO "$OUT/index.html"
ls -la "$OUT"
