// La rival: una capa aparte, detrás de la mesa 3D, que se ve de la cintura para arriba
// (y, si su dibujo la trae, otra capa por encima de la mesa para lo que apoya o estira sobre ella).
// Imo va dibujada en el LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): una espera animada y una postura por momento
// (feliz, apenada, pensando, lanzando, victoria, derrotada…). Son la primera entrega de «los jefes» (Edgar, 24/12/2026).
// Mañana, en este mismo lugar, puede ir un modelo Live2D sin tocar la mesa ni los dados.

import { DADOS, PALOS, TALLAS, OBJETOS_RIVAL, NEGATIVOS, esNumero, ponerCara, caraDeResta, dadoDeMesa, cuentaDeGrupo, totalDeTablero, gruposEnPie, proteger } from './reglas.js';
import { ARTE_IMO } from './arte-imo.js';

// LA ESCALADA: lo que juega la rival en cada una de las 10 rondas de la partida. Al empezar la ronda pone en la mesa
// varias COMBINACIONES (grupos de dados de su saco, en fila): el jugador tiene que romperlas todas con sus jugadas.
// Después de cada jugada, ella juega: refuerza una combinación o lanza un dado negativo. Ronda a ronda trae dados más
// grandes, más combinaciones, más dados negativos y más objetos.
//   grupos      cuántas combinaciones pone en la mesa
//   dados       entre cuántos y cuántos dados tiene cada una
//   tallas      el tamaño de sus dados normales: de cada palo trae tres, de estos tamaños (0 = de 4 caras, 1 = de 6,
//               2 = de 8, 3 = de 20)
//   vale        entre cuánto y cuánto vale cada combinación al empezar (se sortean sus dados hasta que cae ahí)
//   total       entre cuánto y cuánto suman todas al empezar
//   estrella    de cada 10 combinaciones, cuántas traen además un dado con estrella (toda la combinación vale ×2)
//   escudo      de cada 10 combinaciones, cuántas traen además un dado con escudo (para mi primer poder contra ella)
//   especiales  los dados especiales que lleva en el saco (en su mesa solo suman: sus poderes no actúan)
//   suelta      entre cuánto y cuánto vale el dado con el que refuerza
//   negativo    de cada 10 jugadas suyas, cuántas son un dado negativo (las demás, refuerza)
//   resta       entre cuánto y cuánto resta su dado negativo cuando muestra «−N»
//   fijos       los objetos que trae siempre en esa ronda (el suyo: el Mando de Imo, que da el Lag)
//   alAzar      cuántos objetos más trae, sorteados entre los demás (ver OBJETOS_RIVAL en reglas.js)
// Los números se afinan con el laboratorio (herramientas/laboratorio-del-reto.mjs).
export const NIVELES = [
  { grupos: 4, dados: [3, 3], tallas: [1, 1, 1], vale: [12, 30], total: [70, 90], estrella: 0, escudo: 0, especiales: [], suelta: [1, 4], negativo: 0, resta: [2, 4], fijos: [], alAzar: 0 },
  { grupos: 4, dados: [3, 4], tallas: [1, 1, 2], vale: [14, 36], total: [84, 104], estrella: 0, escudo: 0, especiales: [], suelta: [2, 5], negativo: 2, resta: [3, 6], fijos: [], alAzar: 0 },
  { grupos: 5, dados: [3, 4], tallas: [1, 2, 2], vale: [15, 40], total: [108, 135], estrella: 0, escudo: 1, especiales: [], suelta: [2, 6], negativo: 3, resta: [4, 8], fijos: ['mando'], alAzar: 0 },
  { grupos: 5, dados: [3, 4], tallas: [2, 2, 2], vale: [16, 46], total: [130, 160], estrella: 1, escudo: 1, especiales: ['picante'], suelta: [3, 7], negativo: 3, resta: [5, 10], fijos: ['mando'], alAzar: 1 },
  { grupos: 5, dados: [3, 4], tallas: [2, 2, 3], vale: [18, 52], total: [150, 185], estrella: 1, escudo: 2, especiales: ['picante'], suelta: [3, 8], negativo: 4, resta: [6, 12], fijos: ['mando'], alAzar: 1 },
  { grupos: 6, dados: [3, 4], tallas: [2, 2, 3], vale: [18, 54], total: [172, 210], estrella: 1, escudo: 2, especiales: ['picante', 'doble'], suelta: [4, 9], negativo: 4, resta: [8, 14], fijos: ['mando'], alAzar: 1 },
  { grupos: 6, dados: [3, 4], tallas: [2, 3, 3], vale: [20, 56], total: [188, 228], estrella: 2, escudo: 2, especiales: ['picante', 'doble'], suelta: [5, 10], negativo: 4, resta: [10, 18], fijos: ['mando'], alAzar: 2 },
  { grupos: 6, dados: [3, 4], tallas: [2, 3, 3], vale: [20, 58], total: [202, 245], estrella: 2, escudo: 3, especiales: ['picante', 'doble', 'critico'], suelta: [6, 10], negativo: 5, resta: [12, 22], fijos: ['mando'], alAzar: 2 },
  { grupos: 7, dados: [3, 4], tallas: [3, 3, 3], vale: [22, 60], total: [220, 268], estrella: 2, escudo: 3, especiales: ['picante', 'doble', 'critico'], suelta: [7, 11], negativo: 5, resta: [14, 26], fijos: ['mando'], alAzar: 3 },
  { grupos: 7, dados: [3, 4], tallas: [3, 3, 3], vale: [22, 64], total: [238, 290], estrella: 2, escudo: 3, especiales: ['picante', 'picante', 'doble', 'critico'], suelta: [8, 11], negativo: 5, resta: [16, 30], fijos: ['mando'], alAzar: 3 },
];
export const MAX_GRUPOS = 8;        // las combinaciones que caben en su lado de la mesa (las 7 del último nivel y la de su segunda oportunidad)
// El saco de la rival en una ronda: de cada palo, tres dados normales de los tamaños de su nivel, y además sus dados
// especiales.
function sacoDe(nivel) {
  const dados = Object.keys(PALOS).flatMap(palo => nivel.tallas.map(t => { const base = palo + TALLAS[t].lados; return { base, caras: [...DADOS[base].caras] }; }));
  return [...dados, ...nivel.especiales.map(base => ({ base, caras: [...DADOS[base].caras] }))];
}
export const sacoDeNivel = ronda => sacoDe(NIVELES[ronda - 1]);

// Lo que la rival pone en la mesa: de cada dado sale uno de sus números o de sus letras (o el rayo).
function dadoAlAzar(d, azar) {
  const caras = d.caras.filter(c => esNumero(c) || c === 'rayo');
  return dadoDeMesa(d.base, d.caras, caras[Math.floor(azar() * caras.length)]);
}
// Un dado suyo con una cara de habilidad a la vista (la estrella o el escudo): es uno de sus dados normales, con esa cara
// en lugar de su número más bajo.
function dadoCon(saco, habilidad, azar) {
  const normales = saco.filter(d => DADOS[d.base].carta), d = normales[Math.floor(azar() * normales.length)], caras = ponerCara(d.caras, habilidad);
  return dadoDeMesa(d.base, caras, habilidad);
}
// Una combinación: unos dados distintos de su saco y, a veces, uno más con estrella (todo vale ×2) o con escudo.
function grupoAlAzar(nivel, saco, azar, cuantos) {
  const quedan = [...saco], dados = [];
  for (let i = 0; i < cuantos && quedan.length; i++) dados.push(dadoAlAzar(quedan.splice(Math.floor(azar() * quedan.length), 1)[0], azar));
  if (azar() * 10 < nivel.estrella) dados.push(dadoCon(saco, 'estrella', azar));
  if (azar() * 10 < nivel.escudo) dados.push(dadoCon(saco, 'escudo', azar));
  return { dados, quemado: false, rota: false };
}
// Una combinación de su nivel: se sortea hasta que vale entre lo que pide el nivel.
function grupoDeNivel(nivel, s, azar) {
  const [min, max] = nivel.vale, [de, a] = nivel.dados;
  let mejor = null, falta = Infinity;
  for (let intento = 0; intento < 60; intento++) {
    const g = grupoAlAzar(nivel, s, azar, de + Math.floor(azar() * (a - de + 1))), v = cuentaDeGrupo(g).total;
    const lejos = v < min ? min - v : v > max ? v - max : 0;
    if (lejos < falta) { mejor = g; falta = lejos; }
    if (!lejos) break;
  }
  return mejor;
}
// El tablero de una ronda: se sortean sus combinaciones hasta que entre todas suman lo que pide el nivel. «azar()» da
// un número entre 0 y 1: en el juego real lo sortea el servidor del local. «objetos»: los que trae la rival en esta
// ronda (cambian la cuenta).
export function tableroDe(nivel, azar = Math.random, objetos = []) {
  const s = sacoDe(nivel), [min, max] = nivel.total;
  let mejor = null, falta = Infinity;
  for (let intento = 0; intento < 300 && falta > 0; intento++) {
    const t = { grupos: Array.from({ length: nivel.grupos }, () => grupoDeNivel(nivel, s, azar)) }, total = totalDeTablero(t);
    const lejos = total < min ? min - total : total > max ? total - max : 0;
    if (lejos < falta) { mejor = t; falta = lejos; }
  }
  // sus objetos van encima: el Pase de arcade dobla sus combos (sus combinaciones valen más de lo que pide el nivel)
  mejor.plan = null; mejor.pase = objetos.includes('pase'); mejor.paraguas = objetos.includes('paraguas'); mejor.segunda = objetos.includes('segunda');
  if (objetos.includes('omamori')) proteger(mejor);
  return mejor;
}
// Los objetos que trae la rival en una ronda: los fijos de su nivel y otros tantos al azar.
export function objetosDeNivel(nivel, azar = Math.random) {
  const quedan = Object.keys(OBJETOS_RIVAL).filter(o => !nivel.fijos.includes(o)), trae = [...nivel.fijos];
  for (let i = 0; i < nivel.alAzar && quedan.length; i++) trae.push(quedan.splice(Math.floor(azar() * quedan.length), 1)[0]);
  return trae;
}
// LO QUE VA A JUGAR después de mi jugada (se ve antes de que yo juegue): reforzar una de sus combinaciones en pie, o
// lanzar un dado negativo.
export function planDe(nivel, t, azar = Math.random) {
  const en = gruposEnPie(t);
  if (!en.length) return null;
  if (azar() * 10 < nivel.negativo) return { que: 'negativo' };
  return { que: 'refuerzo', grupo: en[Math.floor(azar() * en.length)] };
}
// Los dados con los que refuerza: de su saco, cada uno con uno de sus números, entre lo menos y lo más que suelta en
// ese nivel (en las primeras rondas suelta dados bajos, para que la primera partida no se pierda nada más empezar).
export function refuerzoDe(nivel, azar = Math.random, cuantos = 1) {
  const s = sacoDe(nivel), [min, max] = nivel.suelta;
  return Array.from({ length: cuantos }, () => {
    for (let i = 0; ; i++) { const d = dadoAlAzar(s[Math.floor(azar() * s.length)], azar); if ((d.vale >= min && d.vale <= max) || i > 120) return d; }
  });
}
// Su dado negativo en un nivel: tres caras que restan (de lo menos a lo más de ese nivel) y las tres que alteran mi
// mano (candado, flecha y equis). Y lo que muestra al lanzarlo.
export function negativoDe(nivel) {
  const [min, max] = nivel.resta;
  return [min, Math.round((min + max) / 2), max].map(caraDeResta).concat(NEGATIVOS);
}
export const tirarNegativo = (nivel, azar = Math.random) => { const caras = negativoDe(nivel); return caras[Math.floor(azar() * caras.length)]; };
// Su segunda oportunidad: una combinación más, de su nivel.
export const otroGrupo = (nivel, azar = Math.random) => grupoDeNivel(nivel, sacoDe(nivel), azar).dados;

export const IMO = {
  nombre: 'Imo', kana: 'イモ', color: '#F5BE14',
  mesa: 'arcade',                                    // cada rival juega en su mesa: la de Imo es la sala de juegos
  habilidad: 'lag',                                  // cada rival tiene una habilidad (ver HABILIDADES en reglas.js)
  // Lo que pone en la mesa, sus dados y sus objetos cambian con la ronda: están en NIVELES, aquí arriba.
  // Sus dibujos: cada uno ocupa toda la pantalla (lienzo) y trae dónde va su recorte (arte-imo.js, que escribe
  // herramientas/preparar-arte.py). «cabeza» es dónde va la etiqueta de su gesto y «globo», dónde va lo que dice (en
  // centésimas del alto de la pantalla: cuánto a la derecha del centro y cuánto desde arriba). «animada» es la espera (respira y parpadea; pesa, así que llega después de lo demás) y
  // «quieta», la misma postura sin moverse. «lanza» y «derrotada» traen además la capa que va por encima de la mesa.
  arte: {
    animada: { ...ARTE_IMO.espera, lienzo: true },
    quieta: { ...ARTE_IMO.base, lienzo: true },
    guino: { ...ARTE_IMO['ojos-cerrados'], lienzo: true },
    feliz: { ...ARTE_IMO.feliz, lienzo: true },
    apenada: { ...ARTE_IMO.apenada, lienzo: true },
    pensando: { ...ARTE_IMO.pensando, lienzo: true, cabeza: [0.6, 0.03] },
    lanza: { ...ARTE_IMO.lanzando, lienzo: true },
    victoria: { ...ARTE_IMO.victoria, lienzo: true, cabeza: [0.725, 0.02], globo: [38, 27] },
    derrotada: { ...ARTE_IMO.derrotada, lienzo: true, cabeza: [0.3, 0.33], globo: [27, 14] },
  },
  frases: {
    menu: ['¿Una partida? Diez rondas, cero piedad.', 'Pulsa «Jugar». Te estoy esperando.', '¿Listo para perder con estilo?'],      // en la portada
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: la mía.'],
    ronda: ['Siguiente nivel cargado.', 'Subí de nivel. ¿Y tú?', 'Otra ronda. Ahora voy en serio.', 'Nuevo nivel, nuevos trucos.'],      // al empezar las rondas 2 a 10
    espera: ['Tu turno. Sin presión…', 'Dale, lanza. Yo cuento los cuadros.'],
    tira: ['¡Combo!', 'Ejecutando jugada.', 'Mira y aprende.'],                                     // pone sus combinaciones en la mesa
    reto: ['Rompe mis combinaciones… si puedes.', 'Te toca. Tienes pocas jugadas.', 'A ver cuántas rompes, retador.'],      // ya jugó: ahora me toca romperlas
    responde: ['Refuerzo activado.', 'Toma: un dado más.', '+1 para esa. Sigue intentando.', 'Subo de nivel esa combinación.'],      // refuerza una combinación después de mi jugada
    negativo: ['Toma: dado negativo.', '¡Debuff para ti!', 'Esto te va a doler en la próxima.', 'Lag incoming…'],      // lanza un dado negativo
    tarde: ['¡Oye, esa la iba a reforzar!', 'Me rompiste el plan…'],                                // rompí la combinación que iba a reforzar
    buena: ['¡Ay! Esa era mía.', 'Ok, una menos…', '¡Oye, con cuidado!'],                           // le rompí una combinación
    combo: ['¡¿Combo?!', '¡Eso es trampa! Bueno, no. Pero casi.', '¡Mis combinaciones!'],          // rompí dos o más en la misma jugada
    floja: ['¿Eso es todo? Je, je.', 'Ni un rasguño.', 'Jugada de tutorial.'],                      // mi jugada no alcanzó
    cerca: ['Barra de vida en rojo. Modo serio activado.', '¡Necesito una poción!', 'Solo me queda una…'],      // le queda una sola combinación
    robada: ['¡Oye, ese dado es mío!', '¡Ladrón! Reportado.', '¡Mi combo no!'],                      // uno de mis poderes le quitó puntos
    bloquea: ['¡Bloqueado! Sin daño.', 'Escudo arriba. Sigue intentando.'],                          // su escudo o su paraguas paró mi poder
    frenada: ['¡Oye! Mi dado…', 'Lag… pero para mí.', '¿Un escudo? Qué fastidio.'],                 // mi escudo o mi extintor la frenan
    segunda: ['¡Segunda oportunidad!', 'Aún no. ¡Continue!'],                                         // le rompí la última, pero traía su segunda oportunidad
    gana: ['GG. Tus dados ahora son de mi colección.', 'Game over. ¿Otra moneda?'],
    pierde: ['GG. Esta ronda es tuya.', 'Ronda perdida… cargando revancha.', 'Bien jugado. La próxima va en serio.'],      // pierde una ronda
    pierde_todo: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],                                                     // pierde la última: se acabó la partida
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, casi siempre, otro dibujo por un rato («ms»).
  caras: {
    menu: { gesto: 'saluda', emote: '', arte: 'feliz', ms: 1700 },
    inicio: { gesto: 'saluda', emote: 'Start', arte: 'feliz', ms: 1500 },
    ronda: { gesto: 'saluda', emote: 'Nivel +1', arte: 'guino', ms: 1300 },
    espera: { gesto: 'asiente', emote: '' },
    tira: { gesto: 'empuja', emote: '¡Va!', arte: 'lanza', ms: 1150 },
    reto: { gesto: 'asiente', emote: 'Tu turno', arte: 'guino', ms: 1400 },
    responde: { gesto: 'empuja', emote: '+1', arte: 'lanza', ms: 1150 },
    negativo: { gesto: 'empuja', emote: '−', arte: 'lanza', ms: 1150 },
    tarde: { gesto: 'ladea', emote: '¿Eh?', arte: 'pensando', ms: 1500 },
    buena: { gesto: 'tiembla', emote: '¡Ay!', arte: 'apenada', ms: 1700, gota: true },
    combo: { gesto: 'tiembla', emote: '¡Combo!', arte: 'apenada', ms: 1900, gota: true },
    floja: { gesto: 'salta', emote: '¡Je, je!', arte: 'feliz', ms: 1900 },
    cerca: { gesto: 'tiembla', emote: '¡Poción!', arte: 'apenada', ms: 2000, gota: true },
    robada: { gesto: 'tiembla', emote: '¡Oye!', arte: 'apenada', ms: 1700, gota: true },
    bloquea: { gesto: 'salta', emote: '¡Bloqueo!', arte: 'feliz', ms: 1700 },
    frenada: { gesto: 'ladea', emote: 'Lag…', arte: 'pensando', ms: 1700 },
    segunda: { gesto: 'salta', emote: 'Continue', arte: 'feliz', ms: 1900 },
    gana: { gesto: 'salta', emote: 'GG', arte: 'victoria', ms: 600000 },
    pierde: { gesto: 'tiembla', emote: 'GG…', arte: 'derrotada', ms: 600000 },           // se queda rendida sobre la mesa hasta la ronda siguiente
    pierde_todo: { gesto: 'tiembla', emote: 'GG…', arte: 'derrotada', ms: 600000 },
  },
};

const elegir = a => a[Math.floor(Math.random() * a.length)];

// Hay dos maneras de dibujar a una rival:
//  · un sticker: dice cuánto mide («alto», parte del alto de la pantalla) y cuánto le tapa la mesa («tapado»);
//  · un LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): un dibujo de 1920 × 1080 px que ocupa toda la pantalla, con el borde
//    de la mesa en y = 623. Se marca con «lienzo: true». Puede traer una segunda capa, «encima», con todo lo que pasa por
//    delante del borde de la mesa (manos apoyadas, un brazo que señala al jugador…): esa se dibuja SOBRE la mesa 3D.
//    Si el dibujo viene recortado, «caja» (y «cajaEncima») dicen dónde va el recorte dentro del lienzo: [x, y, ancho, alto].
//    «cabeza» dice dónde va la etiqueta de su gesto (parte del ancho y del alto del lienzo).
export const LIENZO = { ancho: 1920, alto: 1080, mesa: 623 };

export function crearRival(quien, { capa, img, globo, emote, gota, capaEncima, imgEncima }) {
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const capas = [capa, capaEncima].filter(Boolean);
  const cuerpo = img.parentNode, cuerpoEncima = imgEncima ? imgEncima.parentNode : null;
  img.remove(); if (imgEncima) imgEncima.remove();      // cada dibujo lleva su propia imagen (ver «montar»)
  let tArte = 0, tGlobo = 0, tEmote = 0, ultima = '', actual = '', yBorde = 0, altoJuego = 0, escala = 1;
  let piezas = {}, serie = 0, alCambiar = null, pedido = '';
  // La postura de siempre: la espera animada cuando ya llegó (y si no se pidió menos movimiento); si no, la quieta.
  const normal = () => (!calma && piezas.animada ? 'animada' : 'quieta');

  function encuadrar() {
    const a = quien.arte[actual], p = piezas[actual];
    if (!a || !p) return;
    capa.classList.toggle('lienzo', !!a.lienzo);
    if (capaEncima) capaEncima.hidden = !(a.lienzo && p.encima);
    if (a.lienzo) {
      // el lienzo mide lo mismo que la pantalla y su línea de la mesa cae justo en el borde de la mesa 3D
      const alto = altoJuego * escala, arriba = yBorde - alto * LIENZO.mesa / LIENZO.alto;
      for (const c of capas) { c.style.height = alto + 'px'; c.style.width = alto * LIENZO.ancho / LIENZO.alto + 'px'; c.style.top = arriba + 'px'; }
      const [x, y] = a.cabeza || [0.6, 0.03];
      emote.style.left = x * 100 + '%'; emote.style.top = y * 100 + '%';
      gota.style.left = (x - 0.028) * 100 + '%'; gota.style.top = (y + 0.1) * 100 + '%';
    } else {
      const alto = altoJuego * a.alto, el = p.detras;
      capa.style.height = alto + 'px';
      capa.style.width = alto * (el.naturalWidth || 1) / (el.naturalHeight || 1) + 'px';
      capa.style.top = (yBorde - alto * (1 - a.tapado)) + 'px';
      emote.style.left = emote.style.top = gota.style.left = gota.style.top = '';
    }
  }
  // Cambia de dibujo. El cambio se hace cuando el dibujo nuevo ya está listo para pintarse (un instante después, casi
  // siempre): mientras tanto sigue el anterior, y así nunca se ve un hueco. Si entre tanto se pide otro, gana el último.
  function mostrar(nombre) {
    const p = piezas[nombre];
    if (!p) return;
    pedido = nombre;
    if (nombre === actual) return;
    const cambiar = () => {
      if (pedido !== nombre || piezas[nombre] !== p || nombre === actual) return;
      const antes = piezas[actual];
      actual = nombre;
      if (antes && antes !== p) { antes.detras.classList.remove('ver'); if (antes.encima) antes.encima.classList.remove('ver'); }
      p.detras.classList.add('ver'); if (p.encima) p.encima.classList.add('ver');
      encuadrar();
      const g = quien.arte[nombre].globo;      // lo que dice va al lado de la postura, sin taparla
      globo.style.setProperty('--gx', g ? g[0] : ''); globo.style.setProperty('--gy', g ? g[1] : '');
      if (alCambiar) alCambiar(nombre);
    };
    if (!actual) cambiar(); else Promise.all([p.detras, p.encima].map(lista)).then(cambiar);
  }
  // Un dibujo está listo cuando el navegador ya lo tiene descifrado (no solo descargado).
  const lista = el => (el && el.decode ? el.decode().catch(() => {}) : Promise.resolve());
  // Una imagen por dibujo, todas puestas en su sitio y ya cargadas: así el cambio de cara es instantáneo y no parpadea.
  function imagen(src, donde, caja) {
    const el = new Image();
    el.alt = ''; el.draggable = false; el.decoding = 'async';
    if (caja) Object.assign(el.style, { left: caja[0] / LIENZO.ancho * 100 + '%', top: caja[1] / LIENZO.alto * 100 + '%', width: caja[2] / LIENZO.ancho * 100 + '%', height: caja[3] / LIENZO.alto * 100 + '%' });
    const cargada = new Promise(ok => { el.onload = el.onerror = () => ok(el); }).then(() => lista(el));      // descargada y descifrada
    el.src = src; donde.appendChild(el);
    return { el, lista: cargada };
  }
  function pieza(a, porSrc, esperas) {
    if (!porSrc.has(a.src)) {
      const d = imagen(a.src, cuerpo, a.lienzo ? a.caja || [0, 0, LIENZO.ancho, LIENZO.alto] : null);
      const e = a.lienzo && a.encima && cuerpoEncima ? imagen(a.encima, cuerpoEncima, a.cajaEncima || [0, 0, LIENZO.ancho, LIENZO.alto]) : null;
      esperas.push(d.lista); if (e) esperas.push(e.lista);
      porSrc.set(a.src, { detras: d.el, encima: e ? e.el : null });
    }
    return porSrc.get(a.src);
  }
  // Monta todos los dibujos de la rival. La espera animada pesa bastante más que el resto: mientras llega se ve la
  // postura quieta, y cuando termina de cargar la reemplaza sola.
  function montar() {
    const mia = ++serie;
    for (const p of new Set(Object.values(piezas))) { p.detras.remove(); if (p.encima) p.encima.remove(); }
    piezas = {}; actual = ''; pedido = ''; clearTimeout(tArte);
    const porSrc = new Map(), esperas = [];
    for (const [nombre, a] of Object.entries(quien.arte)) if (nombre !== 'animada' || a.src === (quien.arte.quieta || {}).src) piezas[nombre] = pieza(a, porSrc, esperas);
    return Promise.all(esperas).then(() => {
      if (mia !== serie) return;
      mostrar(normal());
      const a = quien.arte.animada;
      if (a && !piezas.animada && !calma) {
        const tarde = [], p = pieza(a, porSrc, tarde);
        Promise.all(tarde).then(() => { if (mia !== serie) return; piezas.animada = p; if (actual === 'quieta') mostrar('animada'); });
      }
    });
  }
  const listo = montar();

  function gesto(nombre) {
    for (const c of capas) c.classList.remove('saluda', 'asiente', 'ladea', 'empuja', 'salta', 'tiembla');
    if (!nombre || calma) return;
    void capa.offsetWidth;                     // reinicia la animación aunque sea el mismo gesto
    for (const c of capas) c.classList.add(nombre);
  }
  function otraCara(nombre, ms) {
    clearTimeout(tArte);
    mostrar(nombre);
    tArte = setTimeout(() => mostrar(normal()), ms);
  }
  function decir(texto, ms = 2600) {
    clearTimeout(tGlobo);
    globo.textContent = texto; globo.hidden = false;
    globo.classList.remove('entra'); void globo.offsetWidth; globo.classList.add('entra');
    if (ms) tGlobo = setTimeout(() => { globo.hidden = true; }, ms);
  }
  function callar() { clearTimeout(tGlobo); globo.hidden = true; clearTimeout(tEmote); emote.hidden = true; gota.hidden = true; }
  function etiqueta(texto, ms = 1500) {
    clearTimeout(tEmote);
    emote.hidden = !texto; emote.textContent = texto || '';
    if (texto) { emote.classList.remove('entra'); void emote.offsetWidth; emote.classList.add('entra'); tEmote = setTimeout(() => { emote.hidden = true; }, ms); }
  }

  return {
    quien, listo, decir, callar, gesto,
    // Un momento del juego: cambia la cara, el gesto y la frase a la vez. Con fraseFija, dice justo eso.
    reaccion(momento, ms, fraseFija) {
      const c = quien.caras[momento] || {};
      let frase = fraseFija || elegir(quien.frases[momento] || quien.frases.espera);
      if (!fraseFija && frase === ultima && (quien.frases[momento] || []).length > 1) frase = quien.frases[momento].find(f => f !== ultima);
      ultima = frase;
      gesto(c.gesto); etiqueta(c.emote); decir(frase, ms);
      if (c.arte && piezas[c.arte]) otraCara(c.arte, c.ms); else { clearTimeout(tArte); mostrar(normal()); }
      gota.hidden = !c.gota;
      if (c.gota) { gota.classList.remove('cae'); void gota.offsetWidth; gota.classList.add('cae'); setTimeout(() => { gota.hidden = true; }, 1300); }
      return frase;
    },
    // Vuelve a su postura de siempre (lo usa el juego al empezar una ronda o al volver al menú).
    reposo() { clearTimeout(tArte); mostrar(normal()); gesto(''); },
    // Qué dibujo se ve ahora (para las pruebas) y un aviso cada vez que cambia.
    viendo: () => actual, alCambiar(f) { alCambiar = f; },
    // Cambia todos sus dibujos de una vez (lo usa el botón de prueba que pone el maniquí de medidas).
    ponerArte(arte) { quien.arte = arte; return montar(); },
    // Coloca a la rival: el borde lejano de la mesa la corta a la altura de la cintura.
    // «k» es 1 en las pantallas 16:9 o más anchas; en las menos anchas la mesa se ve más pequeña y el lienzo se encoge igual.
    colocar(y, alto, k = 1) { yBorde = y; altoJuego = alto; escala = k; encuadrar(); },
  };
}
