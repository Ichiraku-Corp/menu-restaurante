// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: él lanza los dados y guarda el resultado,
// y el teléfono solo recibe los números y los anima. Así nadie puede hacer trampa desde su teléfono.
function dado(caras) {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return 1 + (b[0] % caras);
}

export function decidirChoque(nMios, nRival) {
  return {
    mios: Array.from({ length: nMios }, () => dado(6)),
    rival: Array.from({ length: nRival }, () => dado(6)),
  };
}
