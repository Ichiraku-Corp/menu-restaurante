// Repasa las reglas del juego (web/js/reglas.js y los niveles de web/js/rival.js) con otra calculadora escrita aparte:
//   · LOS DADOS: los normales de 4, 6, 8 y 20 caras en los cuatro palos (sus caras, una por una), los 12 de 4 caras con
//     los que se empieza, los siete especiales y el dado negativo de la rival;
//   · LAS CARAS DE HABILIDAD: que reemplacen el número más bajo, y cuántas le caben a cada dado;
//   · COMBINAR: lo que sale de fundir dos dados (tamaño, palo y caras de habilidad) y cómo queda la partida;
//   · LOS COMBOS: todas las combinaciones de 2 y 3 cartas y muchas manos de 4 a 7, con cada objeto que los cambia: el
//     combo que más suma (par, doble par, color, escalera, trío, full, escalera de color o póker) y cuánto suma;
//   · MI JUGADA con cualquier juego de objetos: el rey, el sol, la luna, el pan, el Calculabot, el Par y el Trío, el
//     Despertador, las galletas, el Dado de la suerte, la resta de un dado negativo y los dados de regalo;
//   · LA MESA DE LA RIVAL: lo que vale cada combinación, y MI ASALTO entero: lo que le hacen la calavera, el ladrón y
//     el fuego (y lo que paran sus escudos y su Paraguas), el golpe, lo que sobra, la de al lado, los dados de regalo y
//     su segunda oportunidad; el refuerzo, su Omamori y la Señorita mochi;
//   · LOS DADOS NEGATIVOS sobre mi mano: el escudo que los para, la resta, el candado, la flecha y la equis;
//   · LA PARTIDA DE 10 RONDAS: con qué se empieza, lo que se cobra al ganar una ronda, la tienda (precios, lo que hace
//     cada compra, hasta dónde se puede subir cada cosa, qué se ofrece y la venta de objetos) y lo que pone la rival en
//     cada nivel, sus objetos, con qué refuerza y sus dados negativos;
//   · y dice cada cuánto sale cada combo en la mejor jugada de una mano de 8 dados de 4 caras.
// uso: node comprobar-reglas.mjs
import { contar, cartas, jugada, paloDe, aRelanzar, poderes, esNumero, valorDe, sitios, DADOS, BARAJA, NORMALES, TALLAS, PALOS, HABILIDADES_DE_CARA, JUGADAS, SACO_BASE, DADOS_CON_PODER, GIROS, DESCARTES, COMBINA, TURNOS, MANO, MAX_TIRO, MAX_REGALO, RESPUESTA, RAYO, RONDAS,
  REY, ASTRO, PAN, CALCULABOT, GALLETAS, PROPINA, DESCUENTO, MAX_OBJETOS, OBJETOS, OBJETOS_RIVAL, NEGATIVOS, esFloja, caraAlta, caraBaja, ponerCara, habilidadesDe, libresDe, caraDeResta, restaDe,
  cuentaDeJugada, dadoDeMesa, cuentaDeGrupo, valeGrupo, gruposEnPie, totalDeTablero, siguienteDe, masAltoDeGrupo, proteger, romper, robar, quemar, golpear, regaloDe, asaltar, reforzar, ponerGrupo, cambiar, sePuedeCambiar, negativoEnMano,
  seCombinan, fusionDe, combinar, tallaDe, TIENDA, comprar, vender, puedeComprar, precioDe, ventaDe, seOfrece, objetivos, ofertasDeTienda, nuevaCorrida, premioDeRonda, jugadasDe, MIN_SACO, MAX_CAMBIOS, EN_TIENDA, OTRAS_OFERTAS } from '../web/js/reglas.js';
import { NIVELES, MAX_GRUPOS, sacoDeNivel, tableroDe, objetosDeNivel, planDe, refuerzoDe, negativoDe, tirarNegativo, otroGrupo } from '../web/js/rival.js';
import { LADOS, CARAS_DE, RANURAS, PRECIO_DE_DADO, PALOS_APARTE, HABILIDADES_APARTE, COMBOS, MIS_OBJETOS, PRECIOS, GALLETAS_APARTE, ASTRO_APARTE, PAN_APARTE, REY_APARTE, esCarta, valeAparte, mejorAparte, jugadaAparte, grupoAparte, alLado,
  asaltoAparte, regaloAparte, fusionAparte, altaAparte, bajaAparte, negativoMal, enSuMesaAparte } from './calculadora-aparte.mjs';

let revisadas = 0, fallos = 0;
const mal = (...que) => { fallos++; if (fallos < 14) console.log(...que.map(x => (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500))); };
const debe = (si, ...que) => { revisadas++; if (!si) mal(...que); return si; };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ordenadas = l => [...l].map(String).sort();
let semilla = 20261224;
const azar = () => { semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const uno = l => l[Math.floor(azar() * l.length)], entre = (a, b) => a + Math.floor(azar() * (b - a + 1));

// ------------------------------------------------------------------ los dados
debe(igual(Object.keys(PALOS), PALOS_APARTE), 'LOS PALOS NO SON PICAS, CORAZONES, DIAMANTES Y TRÉBOLES', Object.keys(PALOS));
debe(igual(TALLAS.map(t => t.lados), LADOS) && igual(Object.keys(HABILIDADES_DE_CARA), HABILIDADES_APARTE), 'LOS TAMAÑOS NO SON 4, 6, 8 Y 20, O LAS CARAS DE HABILIDAD NO SON LAS CINCO ACORDADAS');
debe(NORMALES.length === 16, 'NO HAY 16 DADOS NORMALES (4 TAMAÑOS × 4 PALOS)', NORMALES);
const FORMA = { 4: 'd4', 6: 'cubo', 8: 'diamante', 20: 'd20' };
for (const palo of PALOS_APARTE) for (const [talla, n] of LADOS.entries()) {
  const id = palo + n, d = DADOS[id];
  if (!debe(d && d.carta && d.palo === palo && d.lados === n && d.talla === talla && d.forma === FORMA[n] && d.caras.length === n, 'UN DADO NORMAL NO ES COMO SE ACORDÓ', id, d)) continue;
  debe(igual(ordenadas(d.caras), ordenadas(CARAS_DE[n])), 'UN DADO NORMAL NO TIENE LAS CARAS ACORDADAS', id, d.caras);
  debe(d.ranuras === RANURAS[n] && TALLAS[talla].ranuras === RANURAS[n] && TALLAS[talla].precio === (PRECIO_DE_DADO[n] || 8), 'A UN DADO NO LE CABEN LAS CARAS DE HABILIDAD ACORDADAS (O NO CUESTA LO ACORDADO)', id);
  for (const c of d.caras) { debe(paloDe(id, c) === palo && valorDe(c) === valeAparte(c), 'UNA CARA NO LLEVA EL PALO DE SU DADO O NO VALE LO SUYO', id, c); }
  debe(caraAlta(d.caras) === altaAparte(CARAS_DE[n]) && caraBaja(d.caras) === bajaAparte(CARAS_DE[n]) && d.muestra === altaAparte(CARAS_DE[n]), 'LA CARA MÁS ALTA O LA MÁS BAJA DE UN DADO NO CUADRAN', id);
  debe(n === 20 ? d.caras.filter(c => ['J', 'Q', 'K', 'A'].includes(c)).length === 8 : d.caras.every(c => typeof c === 'number' && c >= 1 && c <= n), 'J, Q, K Y A DEBEN SALIR SOLO EN EL DADO DE 20', id);
}
// el cubo: las caras opuestas suman 7; el de 8, 9
debe(igual(DADOS.picas6.caras, [1, 6, 2, 5, 3, 4]) && igual(DADOS.picas8.caras, [1, 2, 3, 4, 5, 6, 7, 8]), 'EL ORDEN DE LAS CARAS DEL DADO DE 6 O DEL DE 8 CAMBIÓ');
debe(BARAJA.length === 12 && igual(SACO_BASE, BARAJA) && PALOS_APARTE.every(p => BARAJA.filter(id => id === p + 4).length === 3), 'NO SE EMPIEZA CON 12 DADOS DE 4 CARAS, 3 DE CADA PALO', BARAJA);
const ESPECIALES = { espejo: ['espejo'], ladron: [1, 2, 3, 4, 5, 6], dulce: [1, 2, 3, 4, 5, 6], fuego: [1, 2, 3, 4, 5, 6], critico: [1, 2, 3, 4, 5, 6, 'rayo'], picante: [3, 4, 5, 6], doble: [2, 4, 6, 8] };
debe(igual([...DADOS_CON_PODER].sort(), Object.keys(ESPECIALES).sort()), 'LOS DADOS ESPECIALES NO SON LOS SIETE ACORDADOS', DADOS_CON_PODER);
for (const [id, caras] of Object.entries(ESPECIALES)) debe(DADOS[id] && !DADOS[id].carta && !DADOS[id].palo && igual(ordenadas(new Set(DADOS[id].caras)), ordenadas(caras)), 'UN DADO ESPECIAL NO TRAE SUS CARAS', id, DADOS[id] && DADOS[id].caras);
debe(DADOS.critico.caras.length === 20 && DADOS.critico.caras.filter(c => c === 'rayo').length === 2 && RAYO === 20 && valorDe('rayo') === 20, 'EL DADO CRÍTICO NO TIENE 2 RAYOS DE 20 EN SUS 20 CARAS');
debe(igual(DADOS.ladron.poder, 'ladron') && DADOS.fuego.poder === 'fuego' && DADOS.dulce.poder === 'dulce' && igual(poderes(['ladron', 'picas4', 'fuego', 'fuego']), ['ladron', 'fuego']), 'LOS PODERES DE LOS DADOS ESPECIALES NO CUADRAN');
debe(igual(NEGATIVOS, ['candado', 'bajar', 'fuera']) && caraDeResta(7) === '−7' && restaDe('−7') === 7 && restaDe('candado') === 0 && DADOS.negativo.caras.length === 6, 'EL DADO NEGATIVO NO ES COMO SE ACORDÓ');
debe(GIROS === 2 && DESCARTES === 2 && COMBINA === 1 && TURNOS === 5 && MANO === 8 && MAX_TIRO === 5 && MAX_REGALO === 5 && RESPUESTA === 1 && RONDAS === 10, 'LOS NÚMEROS DE LA PARTIDA CAMBIARON (giros, descartes, combinar, jugadas, mano, dados por jugada, regalo, rondas)');
debe(REY === REY_APARTE && ASTRO === ASTRO_APARTE && PAN === PAN_APARTE && CALCULABOT === 3 && GALLETAS === GALLETAS_APARTE && PROPINA === 2 && DESCUENTO === 1 && MAX_OBJETOS === 5, 'LOS NÚMEROS DE LOS OBJETOS CAMBIARON');

// ------------------------------------------------------------------ las caras de habilidad y combinar
// Un dado normal al azar, con algunas caras de habilidad (como se lo iría poniendo la tienda): { base, caras, lados, palo }.
function dadoNormal(n = uno(LADOS), palo = uno(PALOS_APARTE), habs = entre(0, Math.min(3, RANURAS[n]))) {
  let caras = [...DADOS[palo + n].caras];
  for (let i = 0; i < habs; i++) caras = ponerCara(caras, uno(HABILIDADES_APARTE));
  return { base: palo + n, caras, lados: n, palo };
}
for (let i = 0; i < 4000; i++) {
  const d = dadoNormal(), antes = d.caras, h = uno(HABILIDADES_APARTE), baja = bajaAparte(antes), despues = ponerCara(antes, h);
  debe(habilidadesDe(antes).length + libresDe(d) === RANURAS[d.lados], 'LAS RANURAS LIBRES DE UN DADO NO CUADRAN', d);
  debe(despues.length === antes.length && despues.filter(c => c === h).length === antes.filter(c => c === h).length + 1 && despues.filter(c => c === baja).length === antes.filter(c => c === baja).length - 1 && antes.indexOf(baja) === despues.findIndex((c, k) => c !== antes[k]),
    'UNA CARA DE HABILIDAD NO REEMPLAZÓ EL NÚMERO MÁS BAJO DEL DADO', antes, h, despues);
}
for (let i = 0; i < 6000; i++) {
  const a = dadoNormal(), b = azar() < 0.7 ? dadoNormal(a.lados) : dadoNormal(), f = fusionDe(a, b), g = fusionAparte(a, b);
  debe(seCombinan(a, b) === !!g && !!f === !!g, 'SE PUEDEN (O NO) COMBINAR DOS DADOS QUE NO DEBÍAN', a.base, b.base);
  if (f && g) debe(f.base === g.palo + g.lados && igual(ordenadas(f.caras), ordenadas(g.caras)) && f.caras.length === g.lados, 'LO QUE SALE DE COMBINAR DOS DADOS NO CUADRA', a, b, 'debe', g, 'sale', f);
}
debe(!seCombinan({ base: 'picas20', caras: DADOS.picas20.caras }, { base: 'corazones20', caras: DADOS.corazones20.caras }) && !seCombinan({ base: 'ladron', caras: DADOS.ladron.caras }, { base: 'dulce', caras: DADOS.dulce.caras }), 'SE PUEDEN COMBINAR DOS DADOS DE 20 O DOS ESPECIALES');
{                                                 // combinar en la partida: el nuevo queda en el sitio del primero, y el otro se va
  const c = nuevaCorrida(), antes = c.dados.map(d => d.k), a = c.dados[2], b = c.dados[7], n = c.n, nuevo = combinar(c, a.k, b.k);
  debe(nuevo && nuevo.k === n && c.n === n + 1 && nuevo.base === DADOS[a.base].palo + 6 && c.dados.length === 11 && c.dados[2] === nuevo && !c.dados.includes(a) && !c.dados.includes(b) && igual(c.dados.filter(d => d !== nuevo).map(d => d.k), antes.filter(k => k !== a.k && k !== b.k)),
    'COMBINAR EN LA PARTIDA NO DEJA EL DADO NUEVO EN EL SITIO DEL PRIMERO', c.dados.map(d => d.k));
  debe(combinar(c, nuevo.k, c.dados[0].k) === null && c.dados.length === 11 && combinar(c, 999, 0) === null, 'SE COMBINARON DOS DADOS DE DISTINTO TAMAÑO (O UNO QUE NO EXISTE)');
  const d2 = c.dados[0], d3 = c.dados[1]; d2.caras = ponerCara(d2.caras, 'escudo'); d3.caras = ponerCara(d3.caras, 'estrella');
  const m = combinar(c, d2.k, d3.k);
  debe(m && igual(ordenadas(habilidadesDe(m.caras)), ['escudo', 'estrella']) && m.caras.filter(esNumero).length === 4 && !m.caras.includes(1) && !m.caras.includes(2), 'AL COMBINAR, LAS CARAS DE HABILIDAD NO PASARON AL DADO NUEVO', m);
}

// ------------------------------------------------------------------ los combos
debe(igual(JUGADAS.map(j => j.id), Object.keys(COMBOS)) && JUGADAS.every(j => j.por === COMBOS[j.id]), 'LOS COMBOS O LO QUE MULTIPLICAN NO SON LOS ACORDADOS', JUGADAS.map(j => [j.id, j.por]));
const RANGOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A'], MAZO = RANGOS.flatMap(r => PALOS_APARTE.map(p => [r, p]));
const PORES = [null, { par: 3 }, { trio: 4 }, { par: 3, trio: 4 }, { todas: 2 }];
function revisarCombo(cs, por) {                   // cs: [carta, palo, vale]
  const a = mejorAparte(cs, por || {}), j = jugada(cs.map(([rango, palo, vale]) => ({ rango, palo, vale })), por);
  if (!debe(igual(a ? [a.id, a.bono] : null, j ? [j.id, j.bono] : null), 'UN COMBO NO CUADRA', cs, por, 'debe', a, 'sale', j && [j.id, j.bono])) return;
  if (j) {                                         // lo que dice de sus dados: cuáles son y por cuánto se multiplica cada uno
    const suma = j.cuales.reduce((s, i) => s + cs[i][2] * (j.veces[i] - 1), 0) * ((por && por.todas) || 1);
    debe(suma === j.bono && new Set(j.cuales).size === j.cuales.length && j.cuales.every(i => j.veces[i] >= 2), 'LOS DADOS DE UN COMBO NO SUMAN LO QUE DICE', cs, j);
  }
}
for (let a = 0; a < MAZO.length; a++) for (let b = a; b < MAZO.length; b++) {
  revisarCombo([MAZO[a], MAZO[b]].map(c => [...c, valeAparte(c[0])]), null);
  if ((a + b) % 3 === 0) for (let c = b; c < MAZO.length; c++) revisarCombo([MAZO[a], MAZO[b], MAZO[c]].map(x => [...x, valeAparte(x[0])]), PORES[(a + c) % PORES.length]);
}
// manos de 4 a 7 cartas, de pocas cartas distintas (como con dados pequeños) y de muchas, con valores cambiados por los objetos
for (let i = 0; i < 160000; i++) {
  const n = entre(4, i % 9 === 0 ? 7 : 5), pocas = azar() < 0.6, rangos = pocas ? RANGOS.slice(0, entre(3, 8)) : RANGOS, palos = azar() < 0.3 ? PALOS_APARTE.slice(0, 2) : PALOS_APARTE;
  const cs = Array.from({ length: n }, () => { const r = uno(rangos); return [r, azar() < 0.12 ? null : uno(palos), Math.max(0, valeAparte(r) + (azar() < 0.25 ? entre(-1, 5) : 0)) * (azar() < 0.05 ? 3 : 1)]; });
  revisarCombo(cs, uno(PORES));
}

// ------------------------------------------------------------------ mi jugada
// Un dado mío al azar para lanzar: normal (con sus caras de habilidad) o especial, con lo que muestra.
const TIPOS_ESPECIALES = Object.keys(ESPECIALES);
function dadoLanzado(sinEspejo = false) {
  if (azar() < 0.22) { const tipo = uno(TIPOS_ESPECIALES.filter(t => !sinEspejo || t !== 'espejo')); return { tipo, cara: uno(DADOS[tipo].caras), menos: 0, palo: null }; }
  const d = dadoNormal(), cara = uno(d.caras), id = 'prueba' + Math.floor(azar() * 1e9);
  DADOS[id] = { ...DADOS[d.base], caras: d.caras, base: d.base };
  const x = { tipo: id, cara, menos: azar() < 0.1 ? 1 : 0, palo: d.palo };
  return x;
}
const paraAparte = dados => dados.map(d => ({ palo: d.palo, cara: d.cara, menos: d.menos }));
const todosLosObjetos = Object.keys(OBJETOS);
debe(igual(ordenadas(todosLosObjetos), ordenadas(Object.keys(MIS_OBJETOS))) && todosLosObjetos.every(o => OBJETOS[o].precio === MIS_OBJETOS[o]), 'LOS OBJETOS O SUS PRECIOS NO SON LOS ACORDADOS');
const limpiar = () => { for (const k of Object.keys(DADOS)) if (k.startsWith('prueba')) delete DADOS[k]; };
function compararCuenta(dados, o) {
  const a = jugadaAparte(paraAparte(dados), o), r = cuentaDeJugada(dados.map(d => ({ tipo: d.tipo, cara: d.cara, menos: d.menos })), o);
  const sale = { valores: r.valores, suma: r.suma, id: r.jugada ? r.jugada.id : null, bono: r.bono, veces: r.veces, galletas: r.galletas, resta: r.resta, total: r.total, triple: r.triple, monedas: r.monedas, calaveras: r.calaveras, escudos: r.escudos };
  debe(igual(a, sale), 'LA CUENTA DE UNA JUGADA NO CUADRA', dados.map(d => `${DADOS[d.tipo].base || d.tipo}:${d.cara}${d.menos ? '−1' : ''}`), o, 'debe', a, 'sale', sale);
  debe(igual(r.poderes, [...new Set(dados.map(d => DADOS[d.tipo].poder).filter(Boolean))]), 'LOS PODERES DE LA JUGADA NO CUADRAN', r.poderes);
  return r;
}
for (let i = 0; i < 90000; i++) {
  const dados = Array.from({ length: entre(1, 5) }, () => dadoLanzado()), objetos = todosLosObjetos.filter(() => azar() < 0.22);
  compararCuenta(dados, { objetos, primera: azar() < 0.4, copia: azar() < 0.8 ? entre(1, 11) : 0, resta: azar() < 0.25 ? entre(1, 30) : 0, regalo: azar() < 0.25 });
  if (i % 2000 === 0) limpiar();
}
limpiar();
// el trébol relanza solo los dados flojos (1 y 2; con el pan, el 1 ya no es flojo)
debe(esFloja(1) && esFloja(2) && !esFloja(3) && !esFloja('A') && !esFloja('estrella') && esFloja('nada') && !esFloja(1, true) && esFloja(2, true), 'LO QUE ES UN DADO FLOJO NO CUADRA');
debe(igual(aRelanzar([1, 'trebol', 3, 2, 'estrella']), [0, 3]) && igual(aRelanzar([1, 'trebol', 2], true), [2]) && igual(aRelanzar([1, 2, 3]), []), 'EL TRÉBOL NO RELANZA SOLO LOS DADOS FLOJOS');

// ------------------------------------------------------------------ la mesa de la rival y mi asalto
const copiar = t => JSON.parse(JSON.stringify(t));
const comoAparte = t => copiar(t);                  // la calculadora aparte mira los mismos datos: cara, vale, palo, rango, fuera, protegido
let asaltos = 0, conCombo = 0, conRegalo = 0, parados = 0;
for (let ronda = 1; ronda <= RONDAS; ronda++) {
  const nivel = NIVELES[ronda - 1];
  for (let i = 0; i < 700; i++) {
    const objetos = azar() < 0.5 ? Object.keys(OBJETOS_RIVAL).filter(() => azar() < 0.3) : objetosDeNivel(nivel, azar), t = tableroDe(nivel, azar, objetos);
    // lo que vale cada combinación
    t.grupos.forEach((g, k) => { const a = grupoAparte(g, t.pase), c = cuentaDeGrupo(g, t); debe(a.total === c.total && a.total === valeGrupo(t, k) && a.bono === c.bono && a.id === (c.jugada ? c.jugada.id : null) && a.doble === c.doble, 'LO QUE VALE UNA COMBINACIÓN DE LA RIVAL NO CUADRA', g.dados.map(d => d.cara), a, c.total); });
    debe(totalDeTablero(t) === t.grupos.reduce((s, g) => s + grupoAparte(g, t.pase).total, 0) && igual(gruposEnPie(t), t.grupos.map((_, k) => k)), 'EL TOTAL DE SU MESA NO CUADRA');
    // unas cuantas jugadas seguidas contra esa mesa, cada una con sus dados de regalo ya sorteados
    for (let j = 0; j < 4 && gruposEnPie(t).length; j++) {
      const objetivo = uno(gruposEnPie(t)), dados = Array.from({ length: entre(1, 5) }, () => dadoLanzado()), mios = todosLosObjetos.filter(() => azar() < 0.2);
      const fuerte = azar() < 0.55 ? entre(20, 260) : 0;      // muchas veces, una jugada fuerte de sobra: para que haya combos
      const c = cuentaDeJugada(dados.map(d => ({ tipo: d.tipo, cara: d.cara, menos: d.menos })), { objetos: mios, primera: j === 0, copia: masAltoDeGrupo(t, objetivo) });
      c.total += fuerte;
      const regalos = Array.from({ length: 7 }, (_, n) => cuentaDeJugada(Array.from({ length: Math.min(5, n + 1) }, () => dadoLanzado(true)).map(d => ({ tipo: d.tipo, cara: d.cara, menos: 0 })), { objetos: mios, regalo: true }));
      const a = copiar(t), b = comoAparte(t), pedidos = [];
      let n = 0;
      const res = asaltar(a, objetivo, c, (k, sig, copia) => { pedidos.push([k, sig, copia === masAltoDeGrupo(a, sig)]); return regalos[n] ? { cuenta: regalos[n++] } : null; });
      const esp = asaltoAparte(b, objetivo, { total: c.total, calaveras: c.calaveras, poderes: c.poderes, escudos: c.escudos }, regalos);
      asaltos++; if (res.rotas.length > 1) conCombo++; if (n) conRegalo++; parados += res.golpes.reduce((s, g) => s + (g.poderes ? g.poderes.pasos.filter(x => x.parado).length : 0), 0);
      const sale = res.golpes.map(g => ({ grupo: g.grupo, vale: g.vale, fuerza: g.fuerza, rompe: g.rompe, sobra: g.sobra, hechos: g.poderes ? g.poderes.pasos.map(x => ({ que: x.que, parado: !!x.parado })) : [] }));
      debe(igual(sale, esp.golpes) && igual(res.rotas, esp.rotas) && res.frena === (esp.frena || regalos.slice(0, n).some(x => x.escudos > 0)) && res.limpia === esp.limpia && res.segunda === esp.segunda && n === esp.usados && res.combos === Math.max(0, esp.rotas.length - 1),
        'UN ASALTO NO CUADRA', t.grupos.map((g, k) => `${k}:${g.dados.map(d => d.cara).join(',')}=${valeGrupo(t, k)}`), objetivo, c.total, 'debe', esp.golpes, 'sale', sale);
      // los dados de regalo: con la segunda rota, 1; con la tercera, 2… contra la de al lado, y el espejo copia de esa
      debe(pedidos.every(([k, sig, copia], q) => k === regaloAparte(q + 2) && k === regaloDe(q + 2) && sig === res.golpes[q + 2 - 0] ?.grupo && copia), 'LOS DADOS DE REGALO NO SALEN CUANDO DEBEN', pedidos, res.rotas);
      // cómo quedó su mesa
      debe(igual(a.grupos.map(g => [!!g.rota, !!g.quemado, g.dados.map(d => !!d.fuera)]), b.grupos.map(g => [!!g.rota, !!g.quemado, g.dados.map(d => !!d.fuera)])) && !!a.paraguas === !!b.paraguas && !!a.segunda === !!b.segunda, 'SU MESA NO QUEDÓ COMO DEBÍA DESPUÉS DE UN ASALTO');
      debe(res.giros === (c.poderes.includes('dulce') ? 1 : 0) + regalos.slice(0, n).filter(x => x.poderes.includes('dulce')).length && res.monedas === c.monedas + regalos.slice(0, n).reduce((s, x) => s + x.monedas, 0), 'LOS GIROS O LAS MONEDAS DE UN ASALTO NO CUADRAN');
      // sigue la partida con esa mesa: su segunda oportunidad, o un refuerzo
      Object.assign(t, a);
      if (res.segunda) { const nueva = ponerGrupo(t, otroGrupo(nivel, azar)); debe(nueva === t.grupos.length - 1 && !t.grupos[nueva].rota && igual(gruposEnPie(t), [nueva]), 'SU SEGUNDA OPORTUNIDAD NO PUSO UNA COMBINACIÓN NUEVA AL FINAL'); }
      else if (!res.limpia && azar() < 0.6) {
        const g = uno(t.grupos.map((_, k) => k)), antes = valeGrupo(t, g), cuantos = t.grupos[g].dados.length, dados2 = refuerzoDe(nivel, azar, entre(1, 2)), r = reforzar(t, g, dados2);
        if (t.grupos[g].rota) debe(r === null && t.grupos[g].dados.length === cuantos, 'REFORZÓ UNA COMBINACIÓN QUE YA ESTABA ROTA');
        else debe(r && r.grupo === g && r.antes === antes && r.despues === valeGrupo(t, g) && r.despues === grupoAparte(t.grupos[g], t.pase).total && t.grupos[g].dados.length === cuantos + dados2.length && t.grupos[g].dados.slice(-dados2.length).every(d => d.refuerzo) && r.despues >= antes, 'EL REFUERZO NO LE SUMÓ A SU COMBINACIÓN LO QUE DEBÍA', r);
      }
      limpiar();
    }
  }
}
debe(conCombo > asaltos * 0.1 && conRegalo > asaltos * 0.05 && parados > 50, 'LAS PRUEBAS DEL ASALTO NO CUBRIERON COMBOS, REGALOS Y ESCUDOS', asaltos, conCombo, conRegalo, parados);
// la de al lado: la siguiente en pie hacia la derecha, dando la vuelta
for (let i = 0; i < 3000; i++) {
  const t = { grupos: Array.from({ length: entre(1, 8) }, () => ({ dados: [], rota: azar() < 0.4 })) }, k = entre(0, t.grupos.length - 1);
  debe(siguienteDe(t, k) === alLado(t, k), 'LA DE AL LADO NO ES LA SIGUIENTE EN PIE HACIA LA DERECHA', t.grupos.map(g => g.rota), k, siguienteDe(t, k));
}
// los poderes sueltos, el golpe, el Omamori y la Señorita mochi, en una mesa hecha a mano
{
  const d = (base, cara) => dadoDeMesa(base, DADOS[base].caras, cara);
  const mesa = () => ({ grupos: [{ dados: [d('picas6', 6), d('corazones6', 6), d('diamantes6', 2)], quemado: false, rota: false }, { dados: [d('picas8', 8), d('treboles8', 3)], quemado: false, rota: false },
    { dados: [d('picas4', 1)], quemado: false, rota: false }], plan: null, pase: false, paraguas: false, segunda: false });
  let t = mesa();
  debe(valeGrupo(t, 0) === 26 && valeGrupo(t, 1) === 11 && valeGrupo(t, 2) === 1 && totalDeTablero(t) === 38 && masAltoDeGrupo(t, 1) === 8, 'UNA MESA HECHA A MANO NO VALE LO QUE DEBE', [0, 1, 2].map(k => valeGrupo(t, k)));
  let r = romper(t, 0);
  debe(r && r.grupo === 0 && r.dado === 0 && r.vale === 6 && r.baja === 18 && valeGrupo(t, 0) === 8, 'LA CALAVERA NO ROMPIÓ SU DADO MÁS ALTO (EL PRIMERO)', r);
  r = robar(t, 0);
  debe(r && r.dado === 2 && r.vale === 2 && valeGrupo(t, 0) === 6, 'EL LADRÓN NO SE LLEVÓ SU DADO MÁS BAJO', r);
  debe(quemar(t, 0) === null && quemar(t, 1) === null, 'EL FUEGO QUEMÓ UN COMBO QUE NO HABÍA');
  t = mesa(); r = quemar(t, 0);
  debe(r && r.baja === 12 && valeGrupo(t, 0) === 14 && t.grupos[0].quemado, 'EL FUEGO NO QUEMÓ EL COMBO DE LA COMBINACIÓN', r);
  t = mesa(); t.paraguas = true; r = romper(t, 1);
  debe(r && r.parado && r.paraguas && !t.paraguas && valeGrupo(t, 1) === 11 && romper(t, 1).vale === 8, 'SU PARAGUAS NO PARÓ MI PRIMER PODER (Y SOLO ESE)', r);
  t = mesa(); t.paraguas = true; t.grupos[1].dados.push(dadoDeMesa('picas6', ponerCara(DADOS.picas6.caras, 'escudo'), 'escudo'));
  r = robar(t, 1);
  debe(r && r.parado && r.escudo === 2 && t.paraguas && t.grupos[1].dados[2].fuera && valeGrupo(t, 1) === 11, 'EL ESCUDO DE UNA COMBINACIÓN NO PARÓ MI PODER ANTES QUE SU PARAGUAS', r);
  t = mesa(); const cuidado = proteger(t);
  debe(igual(cuidado, { grupo: 1, dado: 0 }) && t.grupos[1].dados[0].protegido && romper(t, 1).vale === 3 && robar(t, 1) === null, 'SU OMAMORI NO CUIDA SU DADO MÁS ALTO', cuidado);
  t = mesa(); r = golpear(t, 1, 10);
  debe(r && !r.rompe && r.vale === 11 && r.sobra === 0 && !t.grupos[1].rota, 'UN GOLPE QUE NO ALCANZA ROMPIÓ LA COMBINACIÓN', r);
  r = golpear(t, 1, 11);
  debe(r && r.rompe && r.sobra === 0 && t.grupos[1].rota && valeGrupo(t, 1) === 0 && golpear(t, 1, 99) === null && igual(gruposEnPie(t), [0, 2]) && siguienteDe(t, 0) === 2 && siguienteDe(t, 2) === 0, 'UN GOLPE QUE IGUALA NO ROMPIÓ LA COMBINACIÓN', r);
  // la Señorita mochi: mi dado por dos suyos
  t = mesa(); const mio = { base: 'treboles4', caras: DADOS.treboles4.caras, cara: 1 };
  debe(sePuedeCambiar(t, [0, 0]) && !sePuedeCambiar(t, [0, 5]) && cambiar(t, mio, [[0, 0], [0, 0]]) === null && cambiar(t, mio, [[0, 0]]) === null, 'LA SEÑORITA MOCHI DEJA CAMBIAR LO QUE NO DEBE');
  debe(cambiar(t, mio, [[0, 0], [2, 0]]) === null && valeGrupo(t, 2) === 1, 'LA SEÑORITA MOCHI DEJÓ VACÍA UNA COMBINACIÓN');
  r = cambiar(t, mio, [[0, 0], [1, 0]]);
  debe(r && igual(r.llegan.map(x => x.cara), [6, 8]) && t.grupos[0].dados[0].mio && t.grupos[0].dados[0].cara === 1 && t.grupos[1].dados[0].fuera && valeGrupo(t, 0) === 9 && valeGrupo(t, 1) === 3 && r.baja === 38 - 13 && !sePuedeCambiar(t, [0, 0]), 'LA SEÑORITA MOCHI NO CAMBIÓ MI DADO POR LOS DOS SUYOS', r);
  t = mesa(); t.paraguas = true; r = cambiar(t, mio, [[0, 0], [1, 0]]);
  debe(r && r.parado && !t.paraguas && totalDeTablero(t) === 38, 'SU PARAGUAS NO PARÓ A LA SEÑORITA MOCHI');
  // lo que cuenta en su mesa un dado suelto con cada cara (por ejemplo uno mío que le dejó la Señorita mochi): el comodín va solo y vale 10
  for (const cara of [1, 4, 'A', 'K', 10, 'comodin', 'estrella', 'escudo', 'trebol', 'calavera', 'rayo', 'espejo']) {
    const base = typeof cara === 'number' && cara <= 4 ? 'treboles4' : 'treboles20', x = dadoDeMesa(base, DADOS[base].caras, cara), y = enSuMesaAparte(cara, 'treboles');
    debe((typeof x.vale === 'number' ? x.vale : null) === y.vale && (x.rango ?? null) === (y.rango ?? null) && (x.palo || null) === (y.palo || null), 'UN DADO SUELTO EN SU MESA NO CUENTA LO QUE DEBE', cara, x, y);
  }
  t = mesa(); r = cambiar(t, { base: 'treboles4', caras: ponerCara(DADOS.treboles4.caras, 'comodin'), cara: 'comodin' }, [[0, 2], [1, 1]]);
  debe(r && igual(r.llegan.map(x => x.cara), [2, 3]) && valeGrupo(t, 0) === 34 && valeGrupo(t, 1) === 8 && grupoAparte({ dados: t.grupos[0].dados.map(x => ({ ...enSuMesaAparte(x.cara, x.palo), fuera: x.fuera })) }).total === 34, 'UN COMODÍN MÍO EN SU MESA NO VALE 10', r, valeGrupo(t, 0));
  t = mesa(); r = cambiar(t, { base: 'treboles4', caras: ponerCara(DADOS.treboles4.caras, 'estrella'), cara: 'estrella' }, [[0, 2], [1, 1]]);
  debe(r && valeGrupo(t, 0) === 48, 'UNA ESTRELLA MÍA EN SU MESA NO DOBLA SU COMBINACIÓN', valeGrupo(t, 0));
  debe(regaloDe(1) === 0 && regaloDe(2) === 1 && regaloDe(3) === 2 && regaloDe(6) === 5 && regaloDe(9) === 5, 'LOS DADOS DE REGALO NO SON 1, 2, 3… HASTA 5');
}

// ------------------------------------------------------------------ los dados negativos sobre mi mano
for (let i = 0; i < 40000; i++) {
  const mano = Array.from({ length: 8 }, () => { if (azar() < 0.15) return null; const d = dadoLanzado(); return { tipo: d.tipo, cara: azar() < 0.06 ? 'escudo' : d.cara, candado: azar() < 0.15 }; });
  const cara = azar() < 0.4 ? caraDeResta(entre(1, 30)) : uno(NEGATIVOS), res = negativoEnMano(mano, cara, azar);
  const m = negativoMal(mano.map(d => (d ? { cara: d.cara, caras: DADOS[d.tipo].caras, candado: d.candado } : null)), cara, res);
  debe(m === '', 'UN DADO NEGATIVO NO HIZO LO QUE DEBÍA: ' + m, mano.map(d => d && d.cara), cara, res);
  if (i % 2000 === 0) limpiar();
}
limpiar();

// ------------------------------------------------------------------ la partida y la tienda
{
  const c = nuevaCorrida();
  debe(c.ronda === 1 && c.monedas === 0 && c.giros === GIROS && c.descartes === DESCARTES && c.turnos === TURNOS && c.mano === MANO && c.objetos.length === 0 && igual(c.dados.map(x => x.base), BARAJA) && c.dados.every((x, k) => x.k === k && igual(x.caras, DADOS[x.base].caras)) && c.n === 12,
    'NO SE EMPIEZA LA PARTIDA COMO SE ACORDÓ', c);
  debe(jugadasDe(c) === 5 && jugadasDe({ ...c, objetos: ['reloj'] }) === 6, 'LAS JUGADAS POR RONDA NO CUADRAN');
  for (let s = 0; s <= 5; s++) debe(premioDeRonda(s, c) === 4 + s && premioDeRonda(s, { ...c, objetos: ['jarra'] }) === 6 + s, 'EL PREMIO DE UNA RONDA NO CUADRA', s);
  debe(MIN_SACO === 5 && MAX_CAMBIOS === 4 && EN_TIENDA === 4 && OTRAS_OFERTAS === 1, 'LOS NÚMEROS DE LA TIENDA CAMBIARON');
}
debe(igual(ordenadas(Object.keys(TIENDA)), ordenadas(Object.keys(PRECIOS))), 'LO QUE SE VENDE EN LA TIENDA NO ES LO ACORDADO', Object.keys(TIENDA).filter(id => PRECIOS[id] === undefined), Object.keys(PRECIOS).filter(id => !TIENDA[id]));
for (const id of Object.keys(TIENDA)) {
  const c = nuevaCorrida(); c.monedas = 50;
  if (id === 'objeto-rey') c.dados.push({ k: c.n++, base: 'picas20', caras: [...DADOS.picas20.caras] });       // el rey solo se ofrece con un dado de 20
  const antes = copiar(c), a = TIENDA[id], o = objetivos(c, id), k = o ? uno(o) : null;
  debe(precioDe(c, id) === PRECIOS[id] && a.precio === PRECIOS[id] && seOfrece(c, id) && puedeComprar(c, id), 'UN ARTÍCULO NO CUESTA LO ACORDADO (O NO SE PUEDE COMPRAR AL EMPEZAR)', id, a.precio);
  debe(comprar(c, id, k) && c.monedas === 50 - PRECIOS[id], 'UNA COMPRA NO COBRÓ SU PRECIO', id);
  const dado = c.dados.find(x => x.k === k), era = antes.dados.find(x => x.k === k);
  let bien;
  if (a.clase === 'cara') bien = igual(ordenadas(dado.caras), ordenadas(ponerCara(era.caras, a.cara))) && dado.caras.filter(x => x === a.cara).length === 1 && c.dados.length === antes.dados.length;
  else if (a.clase === 'normal' || a.clase === 'dado') bien = c.dados.length === antes.dados.length + 1 && c.dados[c.dados.length - 1].base === a.dado && igual(c.dados[c.dados.length - 1].caras, DADOS[a.dado].caras) && c.dados[c.dados.length - 1].k === antes.n && c.n === antes.n + 1;
  else if (a.clase === 'tijera') bien = c.dados.length === antes.dados.length - 1 && !c.dados.some(x => x.k === k);
  else if (a.clase === 'objeto') bien = igual(c.objetos, [a.objeto]);
  else bien = (id === 'giro' ? c.giros === antes.giros + 1 && c.descartes === antes.descartes : c.descartes === antes.descartes + 1 && c.giros === antes.giros);
  debe(bien, 'UNA COMPRA NO HIZO LO SUYO', id, k, c);
  if (a.clase === 'objeto') { debe(!seOfrece(c, id) && ventaDe(a.objeto) === Math.floor(MIS_OBJETOS[a.objeto] / 2) && vender(c, a.objeto) && c.objetos.length === 0 && c.monedas === 50 - PRECIOS[id] + Math.floor(MIS_OBJETOS[a.objeto] / 2) && !vender(c, a.objeto), 'VENDER UN OBJETO NO DEVUELVE LA MITAD', id); }
  const pobre = nuevaCorrida(); pobre.monedas = PRECIOS[id] - 1;
  debe(!puedeComprar(pobre, id) && !comprar(pobre, id, k) && pobre.monedas === PRECIOS[id] - 1, 'SE PUDO COMPRAR SIN MONEDAS', id);
}
{                                                 // los topes y la Membresía
  const c = nuevaCorrida(); c.monedas = 999;
  for (let i = 0; i < 6; i++) { comprar(c, 'giro'); comprar(c, 'descarte'); }
  debe(c.giros === MAX_CAMBIOS && c.descartes === MAX_CAMBIOS && !seOfrece(c, 'giro') && !seOfrece(c, 'descarte'), 'LOS GIROS O LOS DESCARTES PASAN DE SU TOPE', c.giros, c.descartes);
  while (c.dados.length > MIN_SACO) if (!comprar(c, 'tijera', c.dados[0].k)) break;
  debe(c.dados.length === MIN_SACO && !seOfrece(c, 'tijera'), 'LA TIJERA DEJA MENOS DE 5 DADOS', c.dados.length);
  for (const d of c.dados) while (libresDe(d) > 0) comprar(c, 'cara-escudo', d.k);
  debe(c.dados.every(d => habilidadesDe(d.caras).length === 1) && !seOfrece(c, 'cara-escudo') && objetivos(c, 'cara-estrella').length === 0, 'A UN DADO DE 4 LE CABE MÁS DE UNA CARA DE HABILIDAD');
  debe(!seOfrece(nuevaCorrida(), 'objeto-rey'), '«EL REY DE LOS JUEGOS» SE OFRECE SIN TENER UN DADO DE 20');
  const m = nuevaCorrida(); m.monedas = 99; comprar(m, 'objeto-membresia');
  debe(Object.keys(TIENDA).every(id => precioDe(m, id) === Math.max(1, PRECIOS[id] - (id === 'objeto-membresia' ? 0 : 1))), 'LA MEMBRESÍA NO REBAJA 1 MONEDA (NUNCA MENOS DE 1)');
  for (const o of ['calculabot', 'sol', 'luna', 'par']) comprar(m, 'objeto-' + o);
  debe(m.objetos.length === MAX_OBJETOS && !Object.keys(TIENDA).some(id => TIENDA[id].clase === 'objeto' && seOfrece(m, id)), 'CABEN MÁS DE 5 OBJETOS');
}
for (let i = 0; i < 3000; i++) {                  // las ofertas: 4 artículos distintos que sirven; la primera, un dado normal; la segunda, un objeto (si cabe); la tercera, una cara (si le cabe a algún dado)
  const c = nuevaCorrida(); c.monedas = entre(0, 30); c.ronda = entre(2, 10);
  for (let k = 0; k < entre(0, 14); k++) { const id = uno(Object.keys(TIENDA)); if (seOfrece(c, id)) { const o = objetivos(c, id); c.monedas += 9; comprar(c, id, o ? uno(o) : null); } }
  const o = ofertasDeTienda(c, azar), cabeObjeto = Object.keys(TIENDA).some(id => TIENDA[id].clase === 'objeto' && seOfrece(c, id)), cabeCara = c.dados.some(d => libresDe(d) > 0);
  debe(o.length === EN_TIENDA && new Set(o).size === EN_TIENDA && o.every(id => seOfrece(c, id)), 'LAS OFERTAS NO SON 4 ARTÍCULOS DISTINTOS QUE SIRVAN', o);
  debe(TIENDA[o[0]].clase === 'normal' && (!cabeObjeto || TIENDA[o[1]].clase === 'objeto') && (!cabeCara || TIENDA[o[cabeObjeto ? 2 : 1]].clase === 'cara'), 'LAS PRIMERAS OFERTAS NO SON UN DADO, UN OBJETO Y UNA CARA', o);
}

// ------------------------------------------------------------------ lo que juega la rival en cada nivel
debe(NIVELES.length === RONDAS && MAX_GRUPOS === 8, 'NO HAY UN NIVEL POR RONDA (O NO CABEN 8 COMBINACIONES)');
debe(igual(ordenadas(Object.keys(OBJETOS_RIVAL)), ordenadas(['mando', 'control', 'pase', 'omamori', 'paraguas', 'segunda'])), 'LOS OBJETOS DE LA RIVAL NO SON LOS SEIS ACORDADOS');
NIVELES.forEach((n, i) => {
  const ronda = i + 1, saco = sacoDeNivel(ronda), normales = saco.filter(d => DADOS[d.base].carta);
  debe(normales.length === 12 && PALOS_APARTE.every(p => igual(normales.filter(d => DADOS[d.base].palo === p).map(d => DADOS[d.base].talla).sort(), [...n.tallas].sort())) && igual(saco.filter(d => !DADOS[d.base].carta).map(d => d.base), n.especiales), `RONDA ${ronda}: SU SACO NO ES EL DE SU NIVEL`);
  debe(n.grupos >= 4 && n.grupos <= MAX_GRUPOS - 1 && (i === 0 || (n.grupos >= NIVELES[i - 1].grupos && n.total[0] >= NIVELES[i - 1].total[0] && n.negativo >= NIVELES[i - 1].negativo)), `RONDA ${ronda}: SU NIVEL NO SUBE RESPECTO AL ANTERIOR`);
  debe(i === 0 ? n.negativo === 0 && n.fijos.length === 0 && n.alAzar === 0 : true, 'EN LA RONDA 1 LA RIVAL NO DEBE TRAER OBJETOS NI DADOS NEGATIVOS');
  let fuera = 0, negativos = 0;
  for (let k = 0; k < 300; k++) {
    const objetos = objetosDeNivel(n, azar), t = tableroDe(n, azar, objetos), base = tableroDe(n, azar, []);
    debe(n.fijos.every(o => objetos.includes(o)) && objetos.length === n.fijos.length + n.alAzar && new Set(objetos).size === objetos.length, `RONDA ${ronda}: NO TRAE LOS OBJETOS DE SU NIVEL`, objetos);
    debe(t.grupos.length === n.grupos && t.pase === objetos.includes('pase') && t.paraguas === objetos.includes('paraguas') && t.segunda === objetos.includes('segunda') && t.grupos.flatMap(g => g.dados).filter(d => d.protegido).length === (objetos.includes('omamori') ? 1 : 0) && t.plan === null,
      `RONDA ${ronda}: SU MESA NO TIENE LAS COMBINACIONES O LOS OBJETOS DE SU NIVEL`);
    for (const g of base.grupos) {
      const numeros = g.dados.filter(d => typeof d.vale === 'number'), otros = g.dados.filter(d => typeof d.vale !== 'number');
      debe(numeros.length >= n.dados[0] && numeros.length <= n.dados[1] && otros.every(d => d.cara === 'estrella' || d.cara === 'escudo') && otros.length <= 2 && !g.rota && !g.quemado, `RONDA ${ronda}: UNA COMBINACIÓN NO TIENE LOS DADOS DE SU NIVEL`, g.dados.map(d => d.cara));
    }
    const total = totalDeTablero(base);
    if (total < n.total[0] || total > n.total[1] || base.grupos.some((g, q) => valeGrupo(base, q) < n.vale[0] || valeGrupo(base, q) > n.vale[1])) fuera++;
    const r = refuerzoDe(n, azar, 2);
    debe(r.length === 2 && r.every(d => typeof d.vale === 'number' && d.vale >= n.suelta[0] && d.vale <= n.suelta[1] && !d.fuera), `RONDA ${ronda}: NO REFUERZA CON DADOS DE SU NIVEL`, r.map(d => d.vale));
    const p = planDe(n, t, azar);
    debe(p && (p.que === 'negativo' || (p.que === 'refuerzo' && !t.grupos[p.grupo].rota)), `RONDA ${ronda}: SU PLAN NO ES REFORZAR UNA COMBINACIÓN EN PIE NI LANZAR UN DADO NEGATIVO`, p);
    if (p.que === 'negativo') negativos++;
    debe(negativoDe(n).includes(tirarNegativo(n, azar)), `RONDA ${ronda}: SU DADO NEGATIVO MOSTRÓ UNA CARA QUE NO TIENE`);
  }
  const caras = negativoDe(n);
  debe(caras.length === 6 && igual(caras.slice(3), NEGATIVOS) && igual(caras.slice(0, 3).map(restaDe), [n.resta[0], Math.round((n.resta[0] + n.resta[1]) / 2), n.resta[1]]), `RONDA ${ronda}: SU DADO NEGATIVO NO TIENE LAS CARAS DE SU NIVEL`, caras);
  debe(fuera <= 30, `RONDA ${ronda}: LO QUE PONE EN LA MESA SE SALE DE LO QUE PIDE SU NIVEL DEMASIADAS VECES`, fuera);
  debe(Math.abs(negativos / 300 - n.negativo / 10) < 0.1, `RONDA ${ronda}: NO LANZA DADOS NEGATIVOS CADA CUÁNTO DEBE`, negativos, n.negativo);
  debe(planDe(n, { grupos: [{ rota: true }] }, azar) === null, 'HAY PLAN SIN COMBINACIONES EN PIE');
});

console.log(`Dados normales: ${NORMALES.length} · se empieza con ${BARAJA.length} · asaltos probados: ${asaltos} (${conCombo} con combo, ${conRegalo} con dados de regalo, ${parados} poderes parados). Cuentas revisadas: ${revisadas} · no cuadran: ${fallos}`);
// Cada cuánto sale cada combo en la mejor jugada de una mano de 8 dados de 4 caras (los del principio).
{
  const veces = {}; let total = 0; const N = 3000;
  for (let i = 0; i < N; i++) {
    const quedan = [...BARAJA], mano = Array.from({ length: MANO }, () => quedan.splice(Math.floor(azar() * quedan.length), 1)[0]).map(tipo => ({ tipo, cara: uno(DADOS[tipo].caras), menos: 0 }));
    let mejor = null;
    for (let m = 1; m < (1 << mano.length); m++) { const g = mano.filter((_, k) => m & (1 << k)); if (g.length > MAX_TIRO) continue; const c = cuentaDeJugada(g, { objetos: [] }); if (!mejor || c.total > mejor.total) mejor = c; }
    const id = mejor.jugada ? mejor.jugada.id : 'nada'; veces[id] = (veces[id] || 0) + 1; total += mejor.total;
  }
  console.log(`La mejor jugada de una mano del principio (8 dados de 4 caras) vale ${(total / N).toFixed(1)} de media: ${Object.entries(veces).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / N).toFixed(0)} %`).join(' · ')}`);
}
process.exit(fallos ? 1 : 0);
