#!/bin/bash
# Consulta de SOLO LECTURA en producción: la transacción es read only (cualquier escritura falla). Uso: bash sq-lectura.sh "SELECT …"
S=/tmp/claude-0/-home-user-menu-restaurante/8fb87145-0a34-5955-a37d-9404c29a3cba/scratchpad
bash $S/sq.sh "set transaction read only; $1"
