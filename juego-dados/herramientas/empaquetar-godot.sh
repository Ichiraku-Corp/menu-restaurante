#!/bin/bash
# Arma la carpeta de la versión de Godot para una página de vista previa:
# el motor va comprimido (motor.bin, 9 MB) y la página lo descomprime en el teléfono.
# uso: empaquetar-godot.sh <carpeta exportada> <carpeta de salida>
set -e
EXP="$1"; OUT="$2"
rm -rf "$OUT"; mkdir -p "$OUT"
cp "$EXP/index.js" "$EXP/index.pck" "$EXP/index.audio.worklet.js" "$EXP/index.audio.position.worklet.js" "$OUT/"
gzip -9 -c "$EXP/index.wasm" > "$OUT/motor.bin"
sed 's#<script src="index.js"></script>#<script>window.MOTOR_COMPRIMIDO = "motor.bin";</script>\n<script src="index.js"></script>#' "$EXP/index.html" > "$OUT/index.html"
grep -c MOTOR_COMPRIMIDO "$OUT/index.html"
ls -la "$OUT"
