// «¿Pica o no pica?»: las reglas, sin pantalla (las usa el juego y también el laboratorio que mide si leer la cara sirve).
//  · Cada plato trae 5 gyozas y exactamente 2 pican.
//  · Imo ofrece una y dice «pica» o «no pica». A veces miente. Cuando miente se le nota… casi siempre: en la cara
//    (cierra los ojos al sonreír) y en la frase (jura de más). Ninguna de las dos señales es segura.
//  · Yo decido: me la como o se la paso.
//      acierto comiendo (era buena)        +1 para mí
//      acierto pasando (picaba: se quema)  +2 para mí
//      fallo (me como una que pica, o le regalo una buena)   +2 para Imo
//  · Una vez por plato puedo preguntar «¿Segura?»: lo repite, y ahí se le nota mucho más.
//  · Tres platos. Gana quien termine con más puntos.
// Los números salen del laboratorio (herramientas/laboratorio-pica.mjs): comérselas todas o pasárselas todas pierde,
// adivinar gana pocas veces y leer a Imo gana casi siempre.
export const PICA = {
  platos: 3, gyozas: 5, pican: 2,
  puntos: { comerBuena: 1, pasarPicante: 2, fallar: 2 },
  // Las 5 etapas de Imo: en cada una miente más y se le nota menos.
  //   miente: cada cuánto miente · cara: cada cuánto pone la cara pícara [si miente, si dice la verdad] · frase: lo mismo con jurar
  etapas: [
    { miente: 0.34, cara: [0.86, 0.10], frase: [0.70, 0.16] },
    { miente: 0.42, cara: [0.76, 0.16], frase: [0.62, 0.22] },
    { miente: 0.48, cara: [0.68, 0.22], frase: [0.56, 0.28] },
    { miente: 0.50, cara: [0.60, 0.28], frase: [0.50, 0.32] },
    { miente: 0.52, cara: [0.54, 0.34], frase: [0.46, 0.36] },
  ],
  dificultades: 3,           // una partida de dificultad 1 usa las etapas 1, 2 y 3 (una por plato); la 2, las 2, 3 y 4; la 3, las 3, 4 y 5
  segura: [0.92, 0.05],      // con «¿Segura?»: la cara pícara [si miente, si dice la verdad]
};

// Las etapas de los tres platos de una partida, según su dificultad (1, 2 o 3)
export const etapasDe = dificultad => PICA.etapas.slice(Math.max(1, Math.min(PICA.dificultades, dificultad)) - 1).slice(0, PICA.platos);

// Un plato nuevo: cuáles de sus 5 gyozas pican (exactamente 2). «rnd()» da un número entre 0 y 1.
export function nuevoPlato(rnd = Math.random) {
  const pica = Array(PICA.gyozas).fill(false);
  let faltan = PICA.pican;
  while (faltan > 0) { const k = Math.floor(rnd() * PICA.gyozas); if (!pica[k]) { pica[k] = true; faltan--; } }
  return pica;
}
// Lo que dice Imo de una gyoza: { dice: true si afirma «pica», miente, picara: pone la cara pícara, jura: jura de más }
export function loQueDice(pica, nivel, rnd = Math.random) {
  const miente = rnd() < nivel.miente;
  return { dice: miente ? !pica : pica, miente, picara: rnd() < nivel.cara[miente ? 0 : 1], jura: rnd() < nivel.frase[miente ? 0 : 1] };
}
// «¿Segura?»: lo repite (dice lo mismo) y se le nota mucho más en la cara
export function segundaMirada(d, rnd = Math.random) {
  return { ...d, picara: rnd() < PICA.segura[d.miente ? 0 : 1], repetida: true };
}
// Lo que pasa con mi decisión ('comer' o 'pasar'): { yo: puntos míos, imo: puntos de Imo, acierto }
export function resolver(pica, accion) {
  const acierto = (accion === 'pasar') === pica;
  if (!acierto) return { yo: 0, imo: PICA.puntos.fallar, acierto };
  return { yo: accion === 'comer' ? PICA.puntos.comerBuena : PICA.puntos.pasarPicante, imo: 0, acierto };
}
// Cómo termina: 'gana' | 'pierde' | 'empate'
export const resultado = (yo, imo) => (yo > imo ? 'gana' : yo < imo ? 'pierde' : 'empate');
