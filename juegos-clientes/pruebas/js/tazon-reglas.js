// «El tazón perfecto»: las reglas, sin pantalla (las usa el juego y también el laboratorio).
//  · Llega un cliente con un ANTOJO (una o dos cosas: carne, sabor a mar, vegetales, cremoso).
//  · Pasan 8 ingredientes DE UNO EN UNO y en el tazón caben 5: a cada uno le digo «al tazón» o «pasa», sin saber qué viene después.
//  · Cada ingrediente trae uno o dos dibujitos de lo que aporta: los que coinciden con el antojo valen 3; los demás, 1.
//  · Si en el tazón quedan los 4 ingredientes de un plato de la carta, sale la RECETA y el tazón vale el doble.
//  · Entre los 8 siempre viene completa, por lo menos, una receta.
// (Con los 8 a la vista y eligiendo 5, el laboratorio mostró que la respuesta era siempre la misma: la receta. Por eso pasan de uno en uno.)
// Las recetas son del juego: salen de platos conocidos, no de las recetas reales del local.
export const TAZON = { clientes: 5, llegan: 8, caben: 5, vale: { antojo: 3, otro: 1 }, receta: 2, estrellas: [0.8, 0.5] };

export const ANTOJOS = {
  carne: { icono: 'carne', dice: 'con mucha carne' },
  mar: { icono: 'ola', dice: 'con sabor a mar' },
  verde: { icono: 'hoja', dice: 'con vegetales' },
  cremoso: { icono: 'huevo', dice: 'bien cremoso' },
};
// «da»: lo que aporta cada ingrediente ('base' no es antojo de nadie: vale 1 siempre)
export const INGREDIENTES = {
  caldo: { nombre: 'Caldo', da: ['base'] }, fideos: { nombre: 'Fideos', da: ['base'] }, arroz: { nombre: 'Arroz', da: ['base'] },
  empanizado: { nombre: 'Empanizado', da: ['base'] }, salsas: { nombre: 'Salsas', da: ['base'] },
  chashu: { nombre: 'Chashu', da: ['carne', 'carne'] }, cerdo: { nombre: 'Cerdo', da: ['carne', 'carne'] },
  tocineta: { nombre: 'Tocineta', da: ['carne'] }, pollo: { nombre: 'Pollo', da: ['carne'] },
  'huevo-marinado': { nombre: 'Huevo marinado', da: ['cremoso', 'cremoso'] }, huevo: { nombre: 'Huevo', da: ['cremoso'] }, queso: { nombre: 'Queso', da: ['cremoso', 'cremoso'] },
  maiz: { nombre: 'Maíz', da: ['verde'] }, cebollin: { nombre: 'Cebollín', da: ['verde', 'verde'] }, verduras: { nombre: 'Verduras', da: ['verde', 'verde'] },
  nori: { nombre: 'Nori', da: ['mar'] }, naruto: { nombre: 'Naruto', da: ['mar', 'mar'] }, 'camaron-tempura': { nombre: 'Camarón', da: ['mar', 'mar'] },
};
export const RECETAS = {
  tonkotsu: { nombre: 'Tonkotsu', plato: 'plato-ramen-tonkotsu', lleva: ['caldo', 'fideos', 'chashu', 'huevo-marinado'] },
  miso: { nombre: 'Ramen miso', plato: 'plato-ramen-miso', lleva: ['caldo', 'fideos', 'maiz', 'cebollin'] },
  shoyu: { nombre: 'Shoyu', plato: 'plato-ramen-shoyu', lleva: ['caldo', 'fideos', 'nori', 'naruto'] },
  yakisoba: { nombre: 'Yakisoba', plato: 'plato-yakisoba', lleva: ['fideos', 'cerdo', 'verduras', 'salsas'] },
  katsudon: { nombre: 'Katsudon', plato: 'plato-katsudon', lleva: ['arroz', 'cerdo', 'empanizado', 'huevo'] },
  oyakodon: { nombre: 'Oyakodon', plato: 'plato-oyakodon', lleva: ['arroz', 'pollo', 'huevo', 'cebollin'] },
};

// Lo que vale un ingrediente para un antojo
export const valorDe = (x, antojo, regla = TAZON) => INGREDIENTES[x].da.reduce((s, d) => s + (antojo.includes(d) ? regla.vale.antojo : regla.vale.otro), 0);
// La receta que hay entre unos ingredientes (su nombre corto), o null
export function recetaEn(elegidos) {
  for (const [id, r] of Object.entries(RECETAS)) if (r.lleva.every(x => elegidos.includes(x))) return id;
  return null;
}
// Cómo va cada receta: cuántos de sus ingredientes tengo, cuáles faltan, y si ya no se puede (dejé pasar uno, o no me caben los que faltan)
export function recetasAhora(tomadas, pasadas, libres = TAZON.caben - tomadas.length) {
  return Object.entries(RECETAS).map(([id, r]) => {
    const tengo = r.lleva.filter(x => tomadas.includes(x)), faltan = r.lleva.filter(x => !tomadas.includes(x));
    return { id, tengo: tengo.length, faltan, hecha: !faltan.length, muerta: faltan.length > 0 && (faltan.some(x => pasadas.includes(x)) || faltan.length > libres) };
  });
}
// Lo que vale un tazón para un antojo: { suma, receta, total }
export function puntosDe(elegidos, antojo, regla = TAZON) {
  const suma = elegidos.reduce((s, x) => s + valorDe(x, antojo, regla), 0), receta = recetaEn(elegidos);
  return { suma, receta, total: Math.round(suma * (receta ? regla.receta : 1)) };
}
// Un cliente nuevo: su antojo y los 8 ingredientes en el orden en que pasan (siempre viene completa una receta, por lo menos)
export function nuevoCliente(rnd = Math.random) {
  const al = lista => lista[Math.floor(rnd() * lista.length)];
  const tipos = Object.keys(ANTOJOS), a = al(tipos), b = rnd() < 0.3 ? a : al(tipos.filter(t => t !== a));
  const antojo = a === b ? [a] : [a, b];
  const receta = al(Object.keys(RECETAS)), cartas = [...RECETAS[receta].lleva];
  const resto = Object.keys(INGREDIENTES).filter(x => !cartas.includes(x));
  while (cartas.length < TAZON.llegan) cartas.push(resto.splice(Math.floor(rnd() * resto.length), 1)[0]);
  for (let i = cartas.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cartas[i], cartas[j]] = [cartas[j], cartas[i]]; }
  return { antojo, cartas, viene: receta };
}
// ¿Tengo que decidir esta carta, o entra sola (quedan tantas como huecos) o ya no cabe?  → 'elige' | 'entra' | 'llena'
export function queToca(tomadas, quedan) {
  const libres = TAZON.caben - tomadas.length;
  return libres <= 0 ? 'llena' : quedan <= libres ? 'entra' : 'elige';
}
// El mejor tazón que se podía hacer con esas 8 (se prueban todas las maneras de quedarse con 5)
export function mejorTazon(cartas, antojo, regla = TAZON) {
  let mejor = null;
  const prueba = (desde, elegidos) => {
    if (elegidos.length === TAZON.caben) { const p = puntosDe(elegidos, antojo, regla); if (!mejor || p.total > mejor.total) mejor = { ...p, elegidos: [...elegidos] }; return; }
    for (let i = desde; i < cartas.length; i++) { elegidos.push(cartas[i]); prueba(i + 1, elegidos); elegidos.pop(); }
  };
  prueba(0, []);
  return mejor;
}
// Las estrellas de un tazón, comparado con el mejor que se podía: 3, 2 o 1
export const estrellasDe = (total, mejor, regla = TAZON) => (total >= mejor * regla.estrellas[0] ? 3 : total >= mejor * regla.estrellas[1] ? 2 : 1);
