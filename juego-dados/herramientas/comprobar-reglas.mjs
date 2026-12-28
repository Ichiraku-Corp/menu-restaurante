// EL REPASO DE LAS REGLAS: compara lo que cuentan las reglas del juego (web/js/reglas.js y rival.js) con la calculadora
// aparte (calculadora-aparte.mjs, escrita de otra manera y sin usar nada del juego), en muchísimos casos al azar, y
// revisa que el cuadro de la rival, la partida, el premio de los tres y la tienda cumplan lo acordado:
//   · LO ESCRITO: los dados (sus 20 caras, una por una: 13 cartas y 7 caras vacías), los 20 con los que se empieza, los
//     precios y los números de la partida;
//   · MIS JUGADAS con cualquier juego de objetos: lo que vale cada dado, el combo que más suma, lo que multiplica toda la
//     jugada (la estrella, el Despertador, el Número 2, el Guantelete, la ficha roja), las galletas y el oro de mis dados;
//   · EL TRÉBOL (relanza las caras vacías) y LAS HABILIDADES de un dado (cada una ocupa 3 caras vacías; caben 2);
//   · EL CUADRO DE LA RIVAL en cada ronda: 5 casillas, lo que le cabe en cada una, sus escudos, dorados y negativos, la
//     defensa de cada casilla y que todo caiga en lo que pide su nivel;
//   · MIS GOLPES: lo que le hacen la calavera, el ladrón y mi escudo; el choque (fuerza menos defensa), su escudo (la
//     mitad), el daño, el oro de su dado dorado, su segunda oportunidad… y que lo previsto antes de lanzar sea lo que pasa;
//   · LOS DADOS NEGATIVOS sobre mi mano (y que nunca me dejen sin poder jugar);
//   · LA PARTIDA: el oro por ganar, las vueltas, lo que ofrece la tienda y lo que pasa al comprar y vender, y el premio
//     de los tres (lo que ofrecen, lo que piden y lo que dan).
//   node herramientas/comprobar-reglas.mjs [cuántas jugadas=120000] [semilla=1]
import * as R from '../web/js/reglas.js';
import { NIVELES, cuadroDe, cabenEn } from '../web/js/rival.js';
import * as C from './calculadora-aparte.mjs';

const N = +process.argv[2] || 120000;
function semilla(s) { let a = s >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const azar = semilla(+process.argv[3] || 1), entero = n => Math.floor(azar() * n), uno = a => a[entero(a.length)];
let hechas = 0, fallos = 0;
const mal = (que, ...datos) => { fallos++; if (fallos <= 25) console.log('✗', que, ...datos.map(d => (typeof d === 'string' ? d : JSON.stringify(d)))); };
const mira = (bien, que, ...datos) => { hechas++; if (!bien) mal(que, ...datos); };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const enOrden = caras => caras.map(String).sort();

// ---------------------------------------------------------------- 1. lo que está escrito: dados, precios y números
{
  const palo = id => id.replace(/\d/g, '');
  mira(R.BARAJA.length === C.PARTIDA_APARTE.porPalo * 4 && C.PALOS_APARTE.every(p => R.BARAJA.filter(b => b === p + 20).length === C.PARTIDA_APARTE.porPalo), 'el saco inicial no son 20 dados de 20 caras, 5 por palo', R.BARAJA);
  mira(igual([...R.NORMALES].sort(), C.PALOS_APARTE.map(p => p + 20).sort()), 'los dados normales no son uno de 20 caras por palo', R.NORMALES);
  for (const id of R.NORMALES) {
    const d = R.DADOS[id];
    mira(d.palo === palo(id) && d.lados === 20 && d.carta === true && d.forma === 'd20', 'un dado normal mal apuntado', id);
    mira(d.caras.length === 20 && igual(enOrden(d.caras), enOrden(C.CARAS_DE.normal)), 'un dado normal no trae las 13 cartas y 7 caras vacías', id, d.caras);
  }
  for (const id of Object.keys(C.ESPECIALES)) {
    const d = R.DADOS[id];
    mira(d && d.caras.length === 20 && d.forma === 'd20' && igual(enOrden(d.caras), enOrden(C.carasDeDado(id))), 'un dado especial no trae las caras acordadas', id, d && d.caras);
    mira(!d.palo && !d.carta && !!d.neon === (id === 'neon') && !!d.doble === (id === 'doble') && (d.poder || null) === (['dorado', 'ladron', 'dulce'].includes(id) ? id : null), 'un dado especial no hace lo acordado', id);
  }
  mira(R.HUECOS === C.VACIAS && R.POR_HABILIDAD === C.POR_HABILIDAD_APARTE && R.VACIO === C.VACIA && igual(R.CARTAS, C.CARTAS_APARTE), 'las caras vacías o las cartas no son las acordadas');
  mira(igual(Object.keys(R.HABILIDADES_DE_CARA).sort(), [...C.HABILIDADES_APARTE].sort()), 'las habilidades no son las acordadas');
  mira(igual([...R.DADOS_CON_PODER].sort(), Object.keys(C.ESPECIALES).sort()), 'los dados especiales no son los acordados');
  mira(igual(Object.keys(R.OBJETOS).sort(), Object.keys(C.MIS_OBJETOS).sort()), 'los objetos no son los acordados');
  mira(igual(Object.keys(R.FICHAS).sort(), Object.keys(C.MIS_FICHAS).sort()), 'las fichas no son las acordadas');
  mira(igual(Object.keys(R.TIENDA).sort(), Object.keys(C.PRECIOS).sort()), 'la tienda no vende lo acordado', Object.keys(R.TIENDA).filter(k => !(k in C.PRECIOS)), Object.keys(C.PRECIOS).filter(k => !(k in R.TIENDA)));
  for (const [id, a] of Object.entries(R.TIENDA)) mira(a.precio === C.PRECIOS[id], 'un precio no es el acordado', id, a.precio);
  for (const [id, o] of Object.entries(R.OBJETOS)) mira(o.precio === C.MIS_OBJETOS[id] && R.TIENDA['objeto-' + id].precio === o.precio, 'el precio de un objeto no es el acordado', id);
  for (const [id, f] of Object.entries(R.FICHAS)) mira(f.precio === C.MIS_FICHAS[id], 'el precio de una ficha no es el acordado', id);
  const P = C.PARTIDA_APARTE;
  mira(R.RONDAS === P.rondas && R.JEFA_CADA === P.jefaCada && R.TURNOS === P.jugadas && R.CASILLAS === P.casillas && R.MANO === P.mano && R.MAX_TIRO === P.tiro && R.VUELTAS === P.vueltas && R.MAX_VUELTAS === P.maxVueltas && R.MIN_SACO === P.minSaco && R.MAX_OBJETOS === P.objetos && R.MAX_FICHAS === P.fichas && R.POR_CASILLA === P.porCasilla, 'los números de la partida no son los acordados');
  mira(R.PAN === C.PAN_APARTE && R.GALLETAS === C.GALLETAS_APARTE && R.REY === C.REY_APARTE && R.ASTRO === C.ASTRO_APARTE && R.GUANTELETE === C.GUANTELETE_APARTE, 'los números de los objetos no son los acordados');
  mira(Object.entries(C.PIDEN).every(([q, n]) => R.PERSONAJES[q].pide === n) && Object.keys(R.PERSONAJES).length === 3, 'lo que piden los tres no es lo acordado');
  mira(igual(R.JUGADAS.map(j => [j.id, j.por]), Object.entries(C.COMBOS)), 'los combos no multiplican lo acordado');
  mira(NIVELES.length === R.RONDAS && NIVELES.every((n, i) => i === 0 || n.vida >= NIVELES[i - 1].vida), 'la vida de la rival no sube ronda a ronda', NIVELES.map(n => n.vida));
  mira(NIVELES.every(n => n.cartas[0] >= 0 && n.cartas[1] < C.CARTAS_APARTE.length && n.cartas[0] <= n.cartas[1]), 'las cartas de un nivel de la rival no existen', NIVELES.map(n => n.cartas));
  mira([1, 2, 3, 4, 5, 6, 7, 8, 9].every(r => R.esJefa(r) === (r % 3 === 0) && cabenEn(r) === (r % 3 === 0 ? 4 : 2)), 'la jefa no es cada 3 rondas con el doble de dados');
}

// ---------------------------------------------------------------- lo que hace falta para armar casos al azar
const TODOS = [...R.NORMALES, ...R.NORMALES, ...R.DADOS_CON_PODER];      // los dados del jugador: los normales (el doble de veces) y los especiales
const paloAparte = base => (base === 'neon' ? 'neon' : R.DADOS[base].carta ? base.replace(/\d/g, '') : null);
const poderAparte = base => (['dorado', 'ladron', 'dulce'].includes(base) ? base : null);
const aparte = d => ({ palo: paloAparte(d.base), cara: d.cara, poder: poderAparte(d.base), doble: d.base === 'doble' });
// Un dado mío al azar: { base, caras } (a veces con habilidades, puestas a la manera de la calculadora) y lo que muestra.
// «quiero»: que muestre una cara de esas, si la tiene (para que salgan bastantes habilidades y caras vacías).
function dadoAlAzar(quiero = null) {
  const base = uno(TODOS);
  let caras = [...R.DADOS[base].caras];
  const cuantas = azar() < 0.5 ? 0 : 1 + entero(2);
  for (let i = 0; i < cuantas && C.libresAparte(caras) > 0; i++) caras = C.ponerAparte(caras, uno(C.HABILIDADES_APARTE));
  const pedidas = quiero ? caras.filter(c => quiero.includes(c)) : [];
  return { base, caras, cara: pedidas.length ? uno(pedidas) : uno(caras) };
}
let serie = 0;
const tipoDe = d => R.definir('T' + (serie++ % 3000), d.base, d.caras);
const algunos = (lista, max) => { const a = [...lista], r = [], n = entero(max + 1); for (let i = 0; i < n && a.length; i++) r.push(a.splice(entero(a.length), 1)[0]); return r; };
const objetosAlAzar = () => (azar() < 0.08 ? ['guantelete'] : azar() < 0.3 ? [] : algunos(Object.keys(R.OBJETOS), R.MAX_OBJETOS));

// ---------------------------------------------------------------- 2. mis jugadas: la cuenta del juego contra la calculadora
const porCombo = {};
let conVacias = 0, conHabilidad = 0;
for (let n = 0; n < N; n++) {
  // (una de cada cuatro jugadas, solo con cartas: así salen bastantes combos grandes)
  const soloCartas = azar() < 0.25 ? C.CARTAS_APARTE : null;
  const dados = Array.from({ length: 1 + entero(azar() < 0.9 ? 5 : 7) }, () => dadoAlAzar(soloCartas)), objetos = objetosAlAzar();
  const con = { objetos, copia: azar() < 0.3 ? 0 : 1 + entero(11), primera: azar() < 0.4, roja: azar() < 0.2 };
  const k = R.cuentaDeJugada(dados.map(d => ({ tipo: tipoDe(d), cara: d.cara })), con);
  const a = C.jugadaAparte(dados.map(aparte), con);
  const id = k.jugada ? k.jugada.id : null;
  porCombo[id] = (porCombo[id] || 0) + 1;
  if (dados.some(d => d.cara === C.VACIA)) conVacias++;
  if (dados.some(d => C.HABILIDADES_APARTE.includes(d.cara))) conHabilidad++;
  mira(k.total === a.total && k.suma === a.suma && k.bono === a.bono && id === a.id && k.veces === a.veces && k.galletas === a.galletas && k.monedas === a.monedas && k.calaveras === a.calaveras && k.escudos === a.escudos && k.triple === a.triple
    && igual(k.valores, a.valores) && k.poderes.includes('ladron') === a.ladron && k.poderes.includes('dulce') === a.dulce,
  'una jugada no cuenta lo mismo', dados.map(d => d.base + ':' + d.cara), con, { juego: [k.total, k.suma, k.bono, id, k.veces, k.monedas], aparte: [a.total, a.suma, a.bono, a.id, a.veces, a.monedas] });
}

// ---------------------------------------------------------------- 2b. el trébol y las habilidades de un dado
// Con un trébol a la vista se lanzan otra vez las caras vacías (y nada más).
for (let n = 0; n < 20000; n++) {
  const caras = Array.from({ length: 1 + entero(5) }, () => uno([C.VACIA, C.VACIA, C.VACIA, 2, 3, 7, 10, 'J', 'A', 'trebol', 'trebol', 'escudo', 'estrella', 'rayo', 'espejo', 'comodin']));
  mira(igual(R.aRelanzar(caras), C.trebolAparte(caras)), 'el trébol no relanza justo las caras vacías', caras, R.aRelanzar(caras));
}
// Poner una habilidad ocupa 3 caras vacías; caben 2 por dado; la cara más alta y la más baja.
for (let n = 0; n < 20000; n++) {
  const d = dadoAlAzar(), h = uno(C.HABILIDADES_APARTE), antes = [...d.caras], puestas = R.ponerCara(d.caras, h);
  mira(R.libresDe(d) === C.libresAparte(d.caras) && igual(R.habilidadesDe(d.caras).sort(), C.habilidadesAparte(d.caras).sort()), 'las habilidades de un dado no se cuentan como se acordó', d.base, d.caras);
  mira(igual(d.caras, antes) && igual(puestas, C.ponerAparte(antes, h)) && puestas.length === 20, 'poner una habilidad no ocupa sus 3 primeras caras vacías', d.base, antes, h, puestas);
  mira(R.caraAlta(d.caras) === C.altaAparte(d.caras) && R.caraBaja(d.caras) === C.bajaAparte(d.caras), 'la cara más alta o la carta más baja de un dado no es la acordada', d.base, d.caras, [R.caraAlta(d.caras), R.caraBaja(d.caras)]);
}
{
  let caras = [...R.DADOS.picas20.caras];
  mira(R.libresDe({ caras }) === 2, 'a un dado normal nuevo no le caben 2 habilidades');
  caras = R.ponerCara(caras, 'estrella'); caras = R.ponerCara(caras, 'calavera');
  mira(R.libresDe({ caras }) === 0 && caras.filter(c => c === 'estrella').length === 3 && caras.filter(c => c === 'calavera').length === 3 && caras.filter(c => c === C.VACIA).length === 1 && caras.filter(C.esCarta).length === 13, 'un dado con 2 habilidades no queda con 3 caras de cada una y 1 vacía', caras);
  mira(igual(R.ponerCara(caras, 'escudo'), caras.map(c => (c === C.VACIA ? 'escudo' : c))) && R.libresDe(R.DADOS.espejo) === 0 && R.libresDe(R.DADOS.picante) === 0 && R.libresDe(R.DADOS.electro) === 1, 'las habilidades que caben en los dados especiales no son las acordadas');
}

// ---------------------------------------------------------------- 3. el cuadro de la rival, ronda por ronda
const dadoAparte = d => ({ clase: d.clase, cara: d.cara, fuera: !!d.fuera, ...(d.clase === 'normal' ? { vale: C.valeAparte(d.cara), rango: d.cara, palo: d.base.replace(/\d/g, '') } : { vale: null, rango: null, palo: null }) });
const cuadroAparte = q => ({ casillas: q.casillas.map(c => ({ dados: c.dados.map(dadoAparte) })), vida: q.vida, vidaMax: q.vidaMax, pase: q.pase, segunda: q.segunda });
const fueraDeRango = {};
for (let n = 0; n < 9000; n++) {
  const ronda = 1 + n % R.RONDAS, nivel = NIVELES[ronda - 1], extintor = azar() < 0.15, q = cuadroDe(ronda, azar, { extintor }), dados = q.casillas.flatMap(c => c.dados), de = clase => dados.filter(d => d.clase === clase);
  const suyas = C.CARTAS_APARTE.slice(nivel.cartas[0], nivel.cartas[1] + 1);
  mira(q.casillas.length === R.CASILLAS && q.casillas.every(c => c.dados.length <= cabenEn(ronda)), 'el cuadro no tiene 5 casillas o le caben dados de más', ronda);
  mira(q.vida === nivel.vida && q.vidaMax === nivel.vida && q.jefa === (ronda % 3 === 0) && q.pase === nivel.objetos.includes('pase') && q.segunda === nivel.objetos.includes('segunda'), 'la vida o los objetos de la rival no son los de su nivel', ronda);
  mira(!q.casillas[0].dados.some(d => d.clase === 'negativo'), 'un dado negativo en la primera casilla', ronda);
  mira(de('normal').every(d => /^(picas|corazones|diamantes|treboles)20$/.test(d.base) && suyas.includes(d.cara) && d.vale === C.valeAparte(d.cara) && d.rango === d.cara && d.palo === d.base.replace(/\d/g, '')), 'un dado normal de la rival no es de 20 caras o no muestra una carta de su nivel', ronda, de('normal').map(d => d.base + ':' + d.cara));
  mira(de('dorado').every(d => [1, 2, 3].includes(d.cara)) && de('negativo').every(d => R.NEGATIVOS.includes(d.cara)) && de('escudo').every(d => d.cara === 'escudo'), 'un dado suyo muestra algo que no existe', ronda);
  if (extintor) mira(q.casillas[0].dados.length === 0, 'el Extintor no dejó vacía la primera casilla', ronda);
  else {
    mira(de('escudo').length === nivel.escudos && de('dorado').length === nivel.dorados && de('negativo').length === nivel.negativos, 'el cuadro no trae los escudos, dorados o negativos de su nivel', ronda, [de('escudo').length, de('dorado').length, de('negativo').length]);
    const total = q.casillas.reduce((s, _, i) => s + R.defensaDe(q, i), 0);
    if (total < nivel.defensa[0] || total > nivel.defensa[1]) fueraDeRango[ronda] = (fueraDeRango[ronda] || 0) + 1;
    hechas++;
  }
  // la defensa de cada casilla, contra la calculadora
  const qa = cuadroAparte(q);
  q.casillas.forEach((c, i) => {
    const a = C.casillaAparte(qa.casillas[i].dados, q.pase);
    mira(R.defensaDe(q, i) === a.defensa && R.escudosDe(q, i) === a.escudos && R.oroDe(q, i) === a.oro && igual(R.negativosDe(q, i).map(d => d.cara), a.negativos), 'una casilla no cuenta lo mismo', ronda, c.dados.map(d => d.clase + ':' + d.cara), [R.defensaDe(q, i), a.defensa]);
  });
}
for (const [ronda, veces] of Object.entries(fueraDeRango)) mal(`el cuadro de la ronda ${ronda} se salió de la defensa de su nivel ${veces} veces de 1000`);

// ---------------------------------------------------------------- 4. mis golpes: los poderes, el choque y el daño
let conPoder = 0, brutales = 0, revividas = 0;
for (let n = 0; n < Math.round(N / 4); n++) {
  const ronda = 1 + entero(R.RONDAS), q = cuadroDe(ronda, azar), objetos = azar() < 0.15 ? ['guantes', ...algunos(Object.keys(R.OBJETOS).filter(o => o !== 'guantes'), 3)] : objetosAlAzar();
  if (azar() < 0.5) q.vida = 1 + entero(q.vidaMax);
  if (azar() < 0.2) q.segunda = true;
  for (const c of q.casillas) for (const d of c.dados) if (azar() < 0.08) d.fuera = true;      // algunos dados ya no están
  const i = azar() < 0.06 ? R.CASILLAS + entero(2) : entero(R.CASILLAS);                        // a veces, una jugada de más (sin casilla)
  // mis dados: uno de cada cuatro lleva una calavera o un escudo y lo muestra; los demás, casi siempre una carta
  const dados = Array.from({ length: 1 + entero(5) }, () => {
    if (azar() >= 0.25) return dadoAlAzar(azar() < 0.7 ? C.CARTAS_APARTE : null);
    const base = uno(R.NORMALES), h = uno(['calavera', 'escudo']);
    return { base, caras: C.ponerAparte([...R.DADOS[base].caras], h), cara: h };
  });
  const con = { objetos, copia: R.masAltoDeCuadro(q, i), primera: azar() < 0.3, roja: azar() < 0.15 };
  const k = R.cuentaDeJugada(dados.map(d => ({ tipo: tipoDe(d), cara: d.cara })), con), a = C.jugadaAparte(dados.map(aparte), con);
  // lo que copia un espejo: el dado más alto que le queda en el cuadro, de la casilla de ahora en adelante
  const altos = q.casillas.flatMap((c, j) => (j < i ? [] : c.dados.filter(d => !d.fuera && d.clase === 'normal').map(d => C.valeAparte(d.cara))));
  mira(con.copia === (altos.length ? Math.max(...altos) : 0), 'el espejo no copiaría su dado más alto', ronda, i, con.copia);
  const qa = cuadroAparte(q), antes = q.vida, visto = R.prever(q, i, k, { objetos }), intacto = igual(cuadroAparte(q), qa);
  const res = R.asaltar(q, i, k, { objetos }), g = C.golpeAparte(qa, i, a, objetos);
  if (res.poderes.length) conPoder++;
  if (res.brutal) brutales++;
  if (res.revive) revividas++;
  mira(intacto && igual({ ...visto, poderes: 0 }, { ...res, poderes: 0 }), 'lo previsto antes de lanzar no es lo que pasa (o prever toca el cuadro)', ronda, i);
  mira(res.fuerza === g.fuerza && res.defensa === g.defensa && res.pasa === g.pasa && res.escudo === g.escudo && res.dano === g.dano && res.oro === g.oro && res.vida === g.vida && res.vencida === g.vencida && res.revive === g.revive
    && q.vida === g.vida && igual(res.poderes.map(x => [x.que, x.clase]), g.hechos.map(x => [x.que, x.clase])) && res.monedas === a.monedas + g.oro && res.vueltas === (a.dulce ? 1 : 0)
    && res.brutal === (g.dano > 0 && g.dano >= q.vidaMax / 2) && res.falta === Math.max(0, g.defensa - g.fuerza) && res.antes === antes && igual(cuadroAparte(q), qa),
  'un golpe no da lo mismo', ronda, i, dados.map(d => d.base + ':' + d.cara), objetos, { juego: [res.fuerza, res.defensa, res.pasa, res.escudo, res.dano, res.oro, res.vida, res.revive], aparte: [g.fuerza, g.defensa, g.pasa, g.escudo, g.dano, g.oro, g.vida, g.revive] });
}

// ---------------------------------------------------------------- 5. los dados negativos sobre mi mano
for (let n = 0; n < 40000; n++) {
  const mano = Array.from({ length: 1 + entero(8) }, () => (azar() < 0.12 ? null : (d => ({ tipo: tipoDe(d), cara: azar() < 0.07 && d.caras.includes('escudo') ? 'escudo' : d.cara, candado: azar() < 0.1, caras: d.caras }))(dadoAlAzar(azar() < 0.6 ? C.CARTAS_APARTE : null))));
  const cara = uno(R.NEGATIVOS), res = R.negativoEnMano(mano, cara, azar), queja = C.negativoMal(mano, cara, res);
  mira(!queja, 'un dado negativo no hizo lo acordado: ' + queja, cara, mano.map(d => d && d.cara), res);
}

// ---------------------------------------------------------------- 6. la partida: el saco, el oro, las vueltas, el premio y la tienda
{
  const c0 = R.nuevaCorrida();
  mira(c0.ronda === 1 && c0.monedas === 0 && c0.dados.length === 20 && c0.dados.every(d => d.caras.length === 20 && R.libresDe(d) === 2) && !c0.objetos.length && !c0.fichas.length && R.jugadasDe(c0) === 5 && R.vueltasDe(c0) === 3 && R.manoDe(c0) === 7, 'la partida no empieza como se acordó');
  for (let n = 0; n < 20000; n++) {
    const objetos = objetosAlAzar(), monedas = entero(40), ronda = 1 + entero(R.RONDAS), sobran = entero(6), compradas = entero(3), c = { ...R.nuevaCorrida(), objetos, monedas, ronda };
    c.vueltas += compradas;
    mira(R.premioDeRonda(sobran, c, ronda).total === C.premioAparte(sobran, ronda, objetos, monedas), 'el oro por ganar la ronda no es el acordado', sobran, ronda, objetos, monedas);
    mira(R.jugadasDe(c) === C.jugadasAparte(objetos) && R.vueltasDe(c) === C.vueltasAparte(objetos, compradas) && R.manoDe(c) === C.manoAparte(objetos), 'las jugadas, las vueltas o la mano no son las acordadas', objetos);
  }
  // la tienda: lo que ofrece y lo que pasa al comprar y al vender
  let compras = 0;
  for (let n = 0; n < 6000; n++) {
    const c = R.nuevaCorrida();
    c.objetos = objetosAlAzar(); c.fichas = algunos(Object.keys(R.FICHAS), 3); c.monedas = entero(14); c.vueltas += entero(3);
    for (let i = 0, m = entero(6); i < m; i++) R.sumarDado(c, uno(TODOS));
    for (const d of c.dados) if (azar() < 0.2) d.caras = C.ponerAparte(d.caras, uno(C.HABILIDADES_APARTE));
    if (azar() < 0.3) c.dados.splice(0, entero(c.dados.length - R.MIN_SACO + 1));
    const ofertas = R.ofertasDeTienda(c, azar), en = ofertas.filter(Boolean);
    let i = 0, bien = ofertas.length === R.EN_TIENDA && new Set(en).size === en.length && en.every(id => R.seOfrece(c, id));
    for (const [seccion, cuantos] of R.MOSTRADOR) for (let k = 0; k < cuantos; k++, i++) if (ofertas[i] && R.TIENDA[ofertas[i]].seccion !== seccion) bien = false;
    const conRanura = c.dados.some(d => C.libresAparte(d.caras) > 0);
    mira(bien && (!conRanura || en.some(id => R.TIENDA[id].clase === 'cara')), 'las ofertas de la tienda no son como se acordó', ofertas);
    mira(!en.some(id => id.startsWith('objeto-') && (c.objetos.includes(id.slice(7)) || c.objetos.length >= R.MAX_OBJETOS)) && !en.some(id => id.startsWith('ficha-') && c.fichas.length >= R.MAX_FICHAS), 'la tienda ofrece algo que no cabe o que ya tengo', ofertas, c.objetos, c.fichas);
    mira(R.seOfrece(c, 'vuelta') === (c.vueltas < C.PARTIDA_APARTE.maxVueltas) && R.seOfrece(c, 'tijera') === (c.dados.length > R.MIN_SACO), 'la vuelta de más o la tijera se ofrecen cuando no toca', c.vueltas, c.dados.length);
    for (const id of en) {
      if (!R.seOfrece(c, id)) continue;                 // (una compra anterior de esta misma tienda ya llenó su sitio)
      const a = R.TIENDA[id], antes = structuredClone(c), o = R.objetivos(c, id), k = o ? uno(o) : null, cuesta = R.precioDe(c, id);
      mira(cuesta === Math.max(1, C.PRECIOS[id] - (c.objetos.includes('membresia') && id !== 'objeto-membresia' ? 1 : 0)), 'el precio con Membresía no es el acordado', id, cuesta);
      if (a.clase === 'cara') mira(igual([...o].sort(), c.dados.filter(d => C.libresAparte(d.caras) > 0).map(d => d.k).sort()), 'una habilidad no se puede poner justo en los dados a los que les cabe', id);
      const pudo = R.comprar(c, id, k);
      if (antes.monedas < cuesta) { mira(!pudo && igual(c, antes), 'se compró sin oro', id); continue; }
      compras++;
      const dado = k !== null ? c.dados.find(d => d.k === k) : null, era = k !== null ? antes.dados.find(d => d.k === k) : null;
      const efecto = a.clase === 'objeto' ? c.objetos.length === antes.objetos.length + 1 && c.objetos.includes(a.objeto)
        : a.clase === 'ficha' ? c.fichas.length === antes.fichas.length + 1 && c.fichas[c.fichas.length - 1] === a.ficha
          : a.clase === 'dado' || a.clase === 'normal' ? c.dados.length === antes.dados.length + 1 && c.dados[c.dados.length - 1].base === a.dado && igual(c.dados[c.dados.length - 1].caras, R.DADOS[a.dado].caras)
            : a.clase === 'cara' ? igual(dado.caras, C.ponerAparte(era.caras, a.cara)) && C.libresAparte(era.caras) > 0 && dado.base === era.base
              : a.clase === 'tijera' ? c.dados.length === antes.dados.length - 1 && !dado && antes.dados.length > R.MIN_SACO
                : a.clase === 'tinte' ? dado.base === a.palo + 20 && R.DADOS[era.base].carta === true && era.base !== dado.base && igual(dado.caras, era.caras)
                  : id === 'vuelta' ? c.vueltas === antes.vueltas + 1 && c.vueltas <= C.PARTIDA_APARTE.maxVueltas : false;
      mira(pudo && c.monedas === antes.monedas - cuesta && efecto, 'una compra no hizo lo acordado', id, k);
    }
    if (c.objetos.length) { const o = uno(c.objetos), antes = c.monedas, n0 = c.objetos.length; mira(R.vender(c, o) && c.monedas === antes + Math.floor(C.MIS_OBJETOS[o] / 2) && c.objetos.length === n0 - 1 && !c.objetos.includes(o), 'vender un objeto no devuelve la mitad', o); }
    if (c.fichas.length) { const antes = c.monedas, n0 = c.fichas.length; mira(R.venderFicha(c, 0) && c.monedas === antes + 1 && c.fichas.length === n0 - 1, 'vender una ficha no da 1 de oro'); }
  }
  // el premio de los tres: lo que ofrecen y lo que pasa al aceptar
  let tratos = 0;
  for (let n = 0; n < 12000; n++) {
    const c = R.nuevaCorrida();
    c.objetos = algunos(Object.keys(R.OBJETOS), 5); c.fichas = algunos(Object.keys(R.FICHAS), 3); c.monedas = entero(10);
    if (azar() < 0.4) c.dados.splice(0, entero(c.dados.length - R.MIN_SACO + 1));
    if (azar() < 0.2) for (const d of c.dados) { d.caras = C.ponerAparte(C.ponerAparte(d.caras, uno(C.HABILIDADES_APARTE)), uno(C.HABILIDADES_APARTE)); }      // a veces, todos mis dados ya van llenos
    const o = R.ofertasDePremio(c, azar), quien = uno(['angel', 'johnny', 'diablo']), pide = C.PIDEN[quien], conSitio = c.dados.some(d => C.libresAparte(d.caras) > 0);
    mira(conSitio ? o.angel.que === 'cara' && C.HABILIDADES_APARTE.includes(o.angel.cara) : o.angel.que === 'oro' && o.angel.oro === C.TRATO_APARTE.angel, 'lo que ofrece el ángel no es lo acordado', o.angel);
    mira((o.johnny.que === 'fichas' && o.johnny.fichas.length === 2 && o.johnny.fichas.every(f => R.FICHAS[f]) && o.johnny.oro === C.TRATO_APARTE.oro) || (o.johnny.que === 'dado' && R.DADOS_CON_PODER.includes(o.johnny.dado) && R.FICHAS[o.johnny.ficha]), 'lo que ofrece Johnny no es un trato de los acordados', o.johnny);
    mira(c.objetos.length < R.MAX_OBJETOS ? o.diablo.que === 'objeto' && R.OBJETOS[o.diablo.objeto] && !c.objetos.includes(o.diablo.objeto) : o.diablo.que === 'oro' && o.diablo.oro === C.TRATO_APARTE.diablo, 'lo que ofrece el diablo no es lo acordado', o.diablo, c.objetos);
    mira(R.puedePagar(c, quien) === (c.dados.length - pide >= R.MIN_SACO), 'se puede pagar (o no) cuando no toca', quien, c.dados.length);
    const antes = structuredClone(c), pago = c.dados.slice(0, pide).map(d => d.k), sirven = quien === 'angel' ? R.mejorables(c, o.angel, pago) : null, k = sirven && sirven.length ? uno(sirven) : null;
    if (quien === 'angel' && o.angel.que === 'cara') mira(igual([...sirven].sort(), c.dados.filter(d => !pago.includes(d.k) && C.libresAparte(d.caras) > 0).map(d => d.k).sort()), 'el ángel no deja elegir justo los dados a los que les cabe la habilidad');
    mira(R.aceptarPremio(structuredClone(c), quien, o[quien], pago.slice(0, pide - 1), k) === null, 'se aceptó un premio pagando de menos', quien);
    const res = R.aceptarPremio(c, quien, o[quien], pago, k);
    if (!R.puedePagar(antes, quien) || (sirven && !sirven.length)) { mira(res === null && igual(c, antes), 'se aceptó un premio que no se podía', quien); continue; }
    tratos++;
    const of = o[quien], llega = of.que === 'dado' ? 1 : 0, fichasQueDa = of.que === 'fichas' ? of.fichas : of.que === 'dado' && of.ficha ? [of.ficha] : [], caben = Math.max(0, R.MAX_FICHAS - antes.fichas.length);
    const oro = (of.oro || 0) + Math.max(0, fichasQueDa.length - caben) * C.TRATO_APARTE.porFicha, dado = k !== null ? c.dados.find(d => d.k === k) : null, era = k !== null ? antes.dados.find(d => d.k === k) : null;
    const efecto = of.que === 'cara' ? igual(dado.caras, C.ponerAparte(era.caras, of.cara)) && !pago.includes(k)
      : of.que === 'objeto' ? c.objetos.length === antes.objetos.length + 1 && c.objetos.includes(of.objeto)
        : of.que === 'dado' ? c.dados[c.dados.length - 1].base === of.dado : true;
    mira(!!res && c.dados.length === antes.dados.length - pide + llega && !c.dados.some(d => pago.includes(d.k)) && c.monedas === antes.monedas + oro && igual(c.fichas, [...antes.fichas, ...fichasQueDa.slice(0, caben)]) && efecto && c.dados.length >= R.MIN_SACO,
      'aceptar un premio no hizo lo acordado', quien, of, { dados: [antes.dados.length, c.dados.length], oro: [antes.monedas, c.monedas], fichas: [antes.fichas, c.fichas] });
  }
  console.log(`  compras probadas: ${compras} · tratos aceptados: ${tratos}`);
}

console.log(`  combos vistos en las jugadas: ${Object.entries(porCombo).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k === 'null' ? 'ninguno' : k} ${v}`).join(' · ')}`);
console.log(`  jugadas con alguna cara vacía: ${conVacias} · con alguna habilidad: ${conHabilidad}`);
console.log(`  golpes con algún poder: ${conPoder} · golpes brutales: ${brutales} · segundas oportunidades: ${revividas}`);
console.log(fallos ? `\n✗ ${fallos} cosas no cuadran, de ${hechas} comprobadas` : `\n✓ ${hechas} comprobaciones: el juego cuenta lo mismo que la calculadora aparte`);
process.exit(fallos ? 1 : 0);
