// LA SALA: el menú con las cinco pruebas y el ir y venir entre ellas.
// Cada prueba es un archivo aparte (pica.js, tazon.js, marcha.js, palillos.js, mesa7.js) con lo mismo:
//   { id, nombre, anfitrion, color, tipo, dura, retrato, pasos, botones?, salirEn?, jugar(raiz, vida, opcion) → { titulo, texto, cifras, gana } }
import { h, icono, sonar, ajustarLienzo, explicar, terminar, cerrarCarteles, nuevaVida, conSonido, alternarSonido, pedidos, VEL } from './sala.js';
import { pica } from './pica.js';
import { tazon } from './tazon.js';
import { marcha } from './marcha.js';
import { palillos } from './palillos.js';
import { mesa7 } from './mesa7.js';

const JUEGOS = [pica, tazon, marcha, palillos, mesa7];
const lienzo = document.getElementById('lienzo'), capaJuego = document.getElementById('capaJuego'), capaMenu = document.getElementById('capaMenu');
let actual = null;      // la prueba abierta: { juego, vida }

// ---------------------------------------------------------------- el menú
function pintarMenu() {
  const bSonido = h('button', { type: 'button', id: 'bSonido', 'aria-label': 'Sonido', html: icono(conSonido() ? 'sonido' : 'mudo'), class: conSonido() ? '' : 'no',
    onclick: () => { const si = alternarSonido(); bSonido.innerHTML = icono(si ? 'sonido' : 'mudo'); bSonido.classList.toggle('no', !si); } });
  const bCompleta = document.fullscreenEnabled ? h('button', { type: 'button', id: 'bCompleta', 'aria-label': 'Pantalla completa', html: icono('completa'), onclick: pantallaCompleta }) : null;
  capaMenu.replaceChildren(
    h('h1', { texto: 'Sala de juegos' }),
    h('p', { class: 'bajo', html: 'Cinco pruebas cortas para decidir cuál hacemos. <b>Toca una y juega.</b> Nada se guarda.' }),
    h('div', { class: 'ajustes' }, bSonido, bCompleta),
    ...JUEGOS.map((j, i) => h('button', { class: 'tarjeta', type: 'button', 'data-juego': j.id, style: `left:${18 + i * 164}px;--quien:${j.color}`, onclick: () => { sonar('toque'); abrir(j); } },
      h('span', { class: 'foto', style: j.retrato.fondo ? `--fondo:${j.retrato.fondo}` : null }, h('img', { src: j.retrato.src, alt: '', draggable: 'false', style: j.retrato.estilo })),
      h('span', { class: 'num', texto: String(i + 1) }),
      h('b', { class: 'nombre', texto: j.nombre }),
      h('span', { class: 'con', texto: `${j.anfitrion} · ${j.dura}` }),
      h('span', { class: 'tipo pildora celeste', texto: j.tipo }),
      h('span', { class: 'jugar', texto: 'Jugar' }))));
}
function pantallaCompleta() {
  sonar('toque');
  if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
    // si el teléfono lo permite, deja la pantalla acostada
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  }).catch(() => {});
}
function alMenu() {
  if (actual) actual.vida.fin();
  actual = null;
  cerrarCarteles();
  capaJuego.replaceChildren();
  capaMenu.hidden = false;
}

// ---------------------------------------------------------------- abrir una prueba
// El botón de salir pide tocarlo dos veces, para no salirse sin querer en plena partida
function botonSalir(juego) {
  let reloj = 0;
  const b = h('button', { class: 'salir', type: 'button', id: 'bSalir', 'aria-label': 'Salir al menú', texto: '✕', style: juego.salirEn || null,
    onclick: () => {
      if (b.classList.contains('seguro')) { clearTimeout(reloj); sonar('toque'); alMenu(); return; }
      b.classList.add('seguro'); b.textContent = '¿Salir?'; sonar('tic');
      reloj = setTimeout(() => { b.classList.remove('seguro'); b.textContent = '✕'; }, 2400);
    } });
  return b;
}
async function abrir(juego) {
  capaMenu.hidden = true;
  let opcion = null;
  for (;;) {
    const vida = nuevaVida(), raiz = h('div', { class: 'mesa ' + juego.id });
    actual = { juego, vida };
    capaJuego.replaceChildren(raiz);
    if (opcion === null) {
      opcion = await explicar({ nombre: juego.nombre, anfitrion: juego.anfitrion, color: juego.color, pasos: juego.pasos,
        botones: [...(juego.botones || [{ texto: 'Jugar', valor: 'jugar' }]), { texto: 'Volver', valor: 'menu', clase: 'claro' }] });
      if (opcion === 'menu') return alMenu();
    }
    const salir = botonSalir(juego);
    capaJuego.append(salir);
    const fin = await juego.jugar(raiz, vida, opcion);
    if (!vida.viva) return;
    salir.remove();
    const que = await terminar({ ...fin, color: juego.color });
    vida.fin();
    if (que === 'menu') return alMenu();
  }
}

// ---------------------------------------------------------------- arranque
ajustarLienzo(lienzo);
pintarMenu();
// Los dibujos grandes se piden desde ya, para que no parpadeen la primera vez que salen en un juego
for (const f of ['fondo-arcade.webp', 'fondo-ramen.webp', 'fondo-cafe.webp', 'miso.webp', 'dango-moto.webp',
  ...['base', 'feliz', 'ojos-cerrados', 'apenada', 'pensando', 'victoria'].map(x => `imo/${x}.webp`),
  ...['pequeno-01-clasico', 'pequeno-04-senalando', 'pequeno-06-pulgar-arriba', 'pequeno-10-gafas-riendo', 'rabieta-05-argh', 'serio-03-alto'].map(x => `shibu/${x}.webp`)]) new Image().src = 'arte/' + f;
// Para los robots de prueba: abrir una prueba por su nombre corto y mirar qué pasa
window.__sala = { juegos: JUEGOS.map(j => j.id), abrir: id => abrir(JUEGOS.find(j => j.id === id)), alMenu, actual: () => (actual ? actual.juego.id : null), pedidos, vel: VEL };
