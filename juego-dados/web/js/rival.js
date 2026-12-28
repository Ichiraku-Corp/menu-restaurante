// La rival: una capa aparte, detrás de la mesa 3D, que se ve de la cintura para arriba
// (y, si su dibujo la trae, otra capa por encima de la mesa para lo que apoya o estira sobre ella).
// Imo va dibujada en el LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): una espera animada y una postura por momento
// (feliz, apenada, pensando, lanzando, victoria, derrotada…). Son la primera entrega de «los jefes» (Edgar, 24/12/2026).
// Mañana, en este mismo lugar, puede ir un modelo Live2D sin tocar la mesa ni los dados.

import { DADOS, PALOS, CARTAS, CASILLAS, POR_CASILLA, NEGATIVOS, esJefa, dadoDeCuadro, defensaDe } from './reglas.js';
import { ARTE_IMO } from './arte-imo.js';

// LA ESCALADA: la rival en cada una de las 9 rondas de la partida. En cada ronda trae su VIDA y su CUADRO: cinco
// casillas, una por cada jugada mía, con los dados que le cayeron (o ninguno). «Cada vez que se le vence, sigue la
// siguiente ronda, con mejores dados»; las rondas 3, 6 y 9 son contra LA JEFA («lanza el doble de dados y se resiste
// más a ser derrotada») y la que sigue a cada jefa es un poco más suave.
//   vida        la vida con la que empieza la ronda
//   cartas      entre qué cartas salen sus dados normales (son de 20 caras, como los míos): la primera y la última,
//               contando 0 = el 2, 1 = el 3… 8 = el 10, 9 = la J, 10 = la Q, 11 = la K y 12 = la A
//   llenas      en cuántas de las 5 casillas le caen dados normales (los que la defienden)
//   dados       entre cuántos y cuántos dados normales le caen en cada una de esas casillas
//   defensa     entre cuánto y cuánto suma la defensa de todas sus casillas (se sortea el cuadro hasta que cae ahí)
//   escudos     cuántos escudos trae (cada uno en una casilla: ahí solo le llega la mitad del daño)
//   dorados     cuántos dados dorados (dan oro si le hago daño en esa jugada)
//   negativos   cuántos dados negativos (alteran mi mano al empezar esa jugada; nunca van en la primera casilla)
//   objetos     los que trae la jefa (ver OBJETOS_RIVAL en reglas.js)
// En una casilla caben 2 dados (a la jefa, 4), contando los escudos, los dorados y los negativos.
// Los números se afinan con el laboratorio (herramientas/laboratorio-del-duelo.mjs): con dados de 20 caras mis jugadas
// valen bastante más que con los de 6, y la vida y la defensa de la rival subieron con ellas.
export const NIVELES = [
  { vida: 100, cartas: [0, 3], llenas: 3, dados: [1, 1], defensa: [9, 12], escudos: 0, dorados: 0, negativos: 0, objetos: [] },
  { vida: 140, cartas: [0, 5], llenas: 4, dados: [1, 2], defensa: [22, 32], escudos: 0, dorados: 1, negativos: 0, objetos: [] },
  { vida: 165, cartas: [0, 4], llenas: 5, dados: [2, 4], defensa: [73, 104], escudos: 1, dorados: 1, negativos: 0, objetos: [] },
  { vida: 210, cartas: [1, 7], llenas: 4, dados: [1, 2], defensa: [27, 39], escudos: 1, dorados: 1, negativos: 0, objetos: [] },
  { vida: 245, cartas: [2, 8], llenas: 5, dados: [1, 2], defensa: [35, 48], escudos: 1, dorados: 1, negativos: 1, objetos: [] },
  { vida: 280, cartas: [2, 8], llenas: 5, dados: [2, 4], defensa: [125, 190], escudos: 2, dorados: 1, negativos: 1, objetos: ['pase'] },
  { vida: 300, cartas: [4, 10], llenas: 4, dados: [2, 2], defensa: [51, 67], escudos: 1, dorados: 1, negativos: 1, objetos: [] },
  { vida: 325, cartas: [6, 12], llenas: 5, dados: [2, 2], defensa: [56, 66], escudos: 2, dorados: 1, negativos: 1, objetos: [] },
  { vida: 330, cartas: [5, 11], llenas: 5, dados: [2, 3], defensa: [110, 150], escudos: 1, dorados: 1, negativos: 2, objetos: ['segunda'] },
];
// Cuántos dados le caben en una casilla en esa ronda (a la jefa, el doble).
export const cabenEn = ronda => POR_CASILLA * (esJefa(ronda) ? 2 : 1);

const alAzar = (lista, azar) => lista[Math.min(lista.length - 1, Math.floor(azar() * lista.length))];
function mezcla(lista, azar) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(azar() * (i + 1))); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Un dado normal suyo: de 20 caras, de un palo cualquiera, mostrando una de las cartas de su nivel.
function dadoNormal(nivel, azar) {
  const base = alAzar(Object.keys(PALOS), azar) + 20, [desde, hasta] = nivel.cartas;
  return dadoDeCuadro('normal', base, [...DADOS[base].caras], alAzar(CARTAS.slice(desde, hasta + 1), azar));
}
// Los dados que solo lleva ella: el escudo, el dorado (muestra el oro que da: 1, 2 o 3) y el negativo (candado, flecha o equis).
const dadoEscudo = () => dadoDeCuadro('escudo', 'escudoRival', [...DADOS.escudoRival.caras], 'escudo');
const dadoDorado = azar => dadoDeCuadro('dorado', 'oroRival', [...DADOS.oroRival.caras], alAzar([1, 2, 3], azar));
const dadoNegativo = (azar, cara = null) => dadoDeCuadro('negativo', 'negativo', [...DADOS.negativo.caras], cara || alAzar(NEGATIVOS, azar));

// EL CUADRO de una ronda: su vida y sus cinco casillas. Primero se reparten sus escudos, sus dados dorados y sus
// dados negativos (cada clase, en casillas distintas; los negativos, nunca en la primera); después le caen los dados
// normales en las casillas donde todavía caben, y se sortean hasta que la defensa de todo el cuadro cae en lo que pide
// el nivel. «azar()» da un número entre 0 y 1: en el juego real lo sortea el servidor del local.
// «con»: { extintor: mi objeto «Extintor» le deja vacía la primera casilla }.
export function cuadroDe(ronda, azar = Math.random, con = {}) {
  const nivel = NIVELES[ronda - 1], caben = cabenEn(ronda), [min, max] = nivel.defensa, [de, a] = nivel.dados, todas = [...Array(CASILLAS).keys()];
  const fijos = todas.map(() => []);
  const poner = (cuantos, hacer, desde = 0) => { for (const i of mezcla(todas.filter(i => i >= desde && fijos[i].length < caben), azar).slice(0, cuantos)) fijos[i].push(hacer()); };
  poner(nivel.escudos, dadoEscudo);
  poner(nivel.dorados, () => dadoDorado(azar));
  poner(nivel.negativos, () => dadoNegativo(azar), 1);
  let mejor = null, falta = Infinity;
  for (let intento = 0; intento < 400 && falta > 0; intento++) {
    const q = { casillas: todas.map(() => ({ dados: [] })), pase: nivel.objetos.includes('pase') };
    for (const i of mezcla(todas.filter(i => fijos[i].length < caben), azar).slice(0, nivel.llenas)) {
      const n = Math.min(caben - fijos[i].length, de + Math.floor(azar() * (a - de + 1)));
      for (let k = 0; k < n; k++) q.casillas[i].dados.push(dadoNormal(nivel, azar));
    }
    const total = q.casillas.reduce((s, _, i) => s + defensaDe(q, i), 0), lejos = total < min ? min - total : total > max ? total - max : 0;
    if (lejos < falta) { mejor = q; falta = lejos; }
  }
  const casillas = mejor.casillas.map((c, i) => ({ dados: [...c.dados, ...fijos[i]] }));
  if (con.extintor) casillas[0].dados = [];
  return { casillas, vida: nivel.vida, vidaMax: nivel.vida, jefa: esJefa(ronda), pase: mejor.pase, segunda: nivel.objetos.includes('segunda') };
}
// Un cuadro hecho a mano (para las capturas y las pruebas): «texto» dice lo que hay en cada casilla, separadas por
// «/»: un número o una letra = un dado normal con esa cara (de picas; con «c», «d» o «t» detrás, de corazones, diamantes
// o tréboles); «s» = escudo; «o1», «o2», «o3» = dado dorado; «nc», «nb», «nf» = dado negativo (candado, flecha, equis);
// nada = casilla vacía. Por ejemplo: «4,2/s/o2//nc,6d». Las cartas van del 2 al 10, y J, Q, K y A.
export function cuadroEscrito(ronda, texto, vida = null) {
  const nivel = NIVELES[ronda - 1], PALO = { c: 'corazones', d: 'diamantes', t: 'treboles', p: 'picas' }, NEG = { c: 'candado', b: 'bajar', f: 'fuera' };
  const casillas = Array.from({ length: CASILLAS }, (_, i) => ({ dados: (texto.split('/')[i] || '').split(',').map(x => x.trim()).filter(Boolean).map(x => {
    if (x === 's') return dadoEscudo();
    if (/^o[123]$/.test(x)) return dadoDeCuadro('dorado', 'oroRival', [...DADOS.oroRival.caras], +x[1]);
    if (/^n[cbf]$/.test(x)) return dadoNegativo(null, NEG[x[1]]);
    const m = /^(\d+|[ajqk])([pcdt]?)$/i.exec(x);
    if (!m) return null;
    const cara = /\d/.test(m[1]) ? +m[1] : m[1].toUpperCase(), palo = PALO[(m[2] || 'p').toLowerCase()];
    if (!CARTAS.includes(cara)) return null;
    return dadoDeCuadro('normal', palo + 20, [...DADOS[palo + 20].caras], cara);
  }).filter(Boolean) }));
  return { casillas, vida: vida || nivel.vida, vidaMax: vida || nivel.vida, jefa: esJefa(ronda), pase: nivel.objetos.includes('pase'), segunda: nivel.objetos.includes('segunda') };
}

export const IMO = {
  nombre: 'Imo', kana: 'イモ', color: '#F5BE14',
  mesa: 'arcade',                                    // cada rival juega en su mesa: la de Imo es la sala de juegos
  // Su vida, su cuadro y sus objetos cambian con la ronda: están en NIVELES, aquí arriba.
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
    menu: ['¿Una partida? Nueve rondas, cero piedad.', 'Pulsa «Jugar». Te estoy esperando.', '¿Listo para perder con estilo?'],      // en la portada
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: la mía.'],
    ronda: ['Siguiente nivel cargado.', 'Subí de nivel. ¿Y tú?', 'Otra ronda. Ahora traigo mejores dados.', 'Nuevo nivel, nuevos trucos.'],      // al empezar una ronda normal (de la 2 en adelante)
    suave: ['Uf… dame un respiro.', 'Ok, esta ronda la juego tranquila.'],                          // la ronda que sigue a una jefa
    jefa: ['MODO JEFA. Doble de dados, doble de todo.', 'Fase final cargada. Ahora sí voy en serio.', '¡Jefa en pantalla! ¿Guardaste la partida?'],      // rondas 3, 6 y 9
    espera: ['Tu turno. Sin presión…', 'Dale, lanza. Yo cuento los cuadros.'],
    tira: ['¡Mi cuadro!', 'Ejecutando defensa.', 'Mira y planea.'],                                 // le caen los dados de su cuadro
    reto: ['Tienes cinco jugadas. Úsalas bien.', 'Te toca. Mira mi cuadro antes de lanzar.', 'A ver cuánta vida me quitas.'],      // ya tiene su cuadro: ahora me toca
    buena: ['¡Ay! Eso dolió.', '¡Oye, con cuidado!', 'Ok, ok… buen golpe.', '¡Mi barra de vida!'],   // le hice daño
    brutal: ['¡¿CRÍTICO?! ¡Eso es trampa!', '¡Media barra de un golpe!', '¡¡Nerfeen a este jugador!!'],      // un golpe brutal: la mitad de su vida o más
    floja: ['¿Eso es todo? Je, je.', 'Ni un rasguño.', 'Daño: cero. Jugada de tutorial.'],           // mi jugada no pasó su defensa
    escudo: ['¡Escudo arriba! Solo la mitad.', 'Bloqueo perfecto. Bueno, medio.'],                   // su escudo se comió la mitad del daño
    cerca: ['Barra de vida en rojo. Modo serio activado.', '¡Necesito una poción!', 'No, no, no… ¡aguanta!'],      // le queda poca vida
    ultima: ['Última jugada. Sin presión, ¿eh?', 'Te queda una sola jugada…', 'Si fallas esta, gano yo.', 'Última vida, jugador.'],      // empieza mi última jugada y a ella le queda vida
    robada: ['¡Oye, ese dado es mío!', '¡Ladrón! Reportado.', '¡Mi defensa no!'],                    // uno de mis poderes le quitó un dado
    oro: ['¡Mi oro!', 'Ese dado dorado era para mí…'],                                              // cobré su dado dorado
    negativo: ['Toma: dado negativo.', '¡Debuff para ti!', 'Lag incoming…'],                         // su dado negativo cae sobre mi mano
    frenada: ['¡Oye! Mi dado…', '¿Un escudo? Qué fastidio.', 'Bloqueado… por esta vez.'],           // mi escudo paró su dado negativo
    revive: ['¡Segunda oportunidad!', 'Aún no. ¡Continue!'],                                         // se quedó sin vida, pero traía su segunda oportunidad
    gana: ['GG. Tus dados ahora son de mi colección.', 'Game over. ¿Otra moneda?'],
    pierde: ['GG. Esta ronda es tuya.', 'Ronda perdida… cargando revancha.', 'Bien jugado. La próxima va en serio.'],      // pierde una ronda
    pierde_todo: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],                                                     // pierde la última: se acabó la partida
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, casi siempre, otro dibujo por un rato («ms»).
  caras: {
    menu: { gesto: 'saluda', emote: '', arte: 'feliz', ms: 1700 },
    inicio: { gesto: 'saluda', emote: 'Start', arte: 'feliz', ms: 1500 },
    ronda: { gesto: 'saluda', emote: 'Nivel +1', arte: 'guino', ms: 1300 },
    suave: { gesto: 'ladea', emote: 'Uf…', arte: 'pensando', ms: 1500 },
    jefa: { gesto: 'salta', emote: '¡JEFA!', arte: 'victoria', ms: 1900 },
    espera: { gesto: 'asiente', emote: '' },
    tira: { gesto: 'empuja', emote: '¡Va!', arte: 'lanza', ms: 1150 },
    reto: { gesto: 'asiente', emote: 'Tu turno', arte: 'guino', ms: 1400 },
    buena: { gesto: 'tiembla', emote: '¡Ay!', arte: 'apenada', ms: 1500, gota: true },
    brutal: { gesto: 'tiembla', emote: '¡¡CRÍTICO!!', arte: 'apenada', ms: 2200, gota: true },
    floja: { gesto: 'salta', emote: '¡Je, je!', arte: 'feliz', ms: 1700 },
    escudo: { gesto: 'salta', emote: '¡Bloqueo!', arte: 'feliz', ms: 1600 },
    cerca: { gesto: 'tiembla', emote: '¡Poción!', arte: 'apenada', ms: 2000, gota: true },
    ultima: { gesto: 'asiente', emote: '¡Última!', arte: 'guino', ms: 1700 },
    robada: { gesto: 'tiembla', emote: '¡Oye!', arte: 'apenada', ms: 1600, gota: true },
    oro: { gesto: 'ladea', emote: '¡Mi oro!', arte: 'apenada', ms: 1500 },
    negativo: { gesto: 'empuja', emote: '−', arte: 'lanza', ms: 1150 },
    frenada: { gesto: 'ladea', emote: 'Lag…', arte: 'pensando', ms: 1600 },
    revive: { gesto: 'salta', emote: 'Continue', arte: 'feliz', ms: 1900 },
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
