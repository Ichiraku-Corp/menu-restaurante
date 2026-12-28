// LA SALA DE PRUEBAS: lo que comparten las cinco pruebas de juegos para los clientes.
//  · El lienzo: todo se dibuja en una pantalla fija de 844 × 390 (un teléfono en horizontal) que se agranda o se
//    achica entera para caber en cualquier pantalla. Con el teléfono en vertical se dibuja girada: basta voltearlo.
//  · Los sonidos: unos pocos, hechos por código (no hay archivos de sonido).
//  · La explicación de tres pasos antes de jugar y el cartel del final.
// Son PRUEBAS para sentir cada idea, no juegos terminados. Nada se guarda ni se conecta a la caja, la base o los puntos.

export const LIENZO = { ancho: 844, alto: 390 };
// ?vel=4 hace que todo vaya 4 veces más rápido (solo lo usan los robots de prueba)
export const VEL = Math.max(0.25, +new URLSearchParams(location.search).get('vel') || 1);

// ---------------------------------------------------------------- ayudas
export const azar = n => Math.floor(Math.random() * n);
export const uno = lista => lista[azar(lista.length)];
export function mezcla(lista, rnd = Math.random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Un elemento nuevo: h('div', { class: 'x', style: 'left:4px', html: '<b>hola</b>', onclick: f }, hijo1, hijo2…)
export function h(etiqueta, attrs = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'html') e.innerHTML = v;
    else if (k === 'texto') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of hijos.flat()) if (x !== null && x !== undefined && x !== false) e.append(x);
  return e;
}
export const icono = (id, clase = 'icono') => `<svg class="${clase}" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
export const px = (nombre, lado, clase = '') => `<img class="px ${clase}" src="arte/px/${nombre}.png" width="${lado}" height="${lado}" alt="" draggable="false">`;

// Cada prueba tiene su «vida»: cuando se sale de ella, lo que estaba esperando ya no sigue.
// vida.espera(ms) espera (acelerado con ?vel=); vida.cada(ms, f) repite; vida.luego(ms, f) programa; vida.fin() lo corta todo.
export function nuevaVida() {
  const v = { viva: true, relojes: new Set() };
  v.espera = ms => new Promise(res => { const t = setTimeout(() => { v.relojes.delete(t); if (v.viva) res(); }, ms / VEL); v.relojes.add(t); });
  v.luego = (ms, f) => { const t = setTimeout(() => { v.relojes.delete(t); if (v.viva) f(); }, ms / VEL); v.relojes.add(t); return t; };
  v.cada = (ms, f) => { const t = setInterval(() => { if (v.viva) f(); }, ms / VEL); v.relojes.add(t); return t; };
  v.quita = t => { clearTimeout(t); clearInterval(t); v.relojes.delete(t); };
  v.fin = () => { v.viva = false; for (const t of v.relojes) { clearTimeout(t); clearInterval(t); } v.relojes.clear(); };
  return v;
}

// ---------------------------------------------------------------- los sonidos
let ctx = null, mudo = false;
export const pedidos = [];      // los sonidos que se pidieron (lo miran los robots de prueba)
function audio() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
function nota(f, dura, { tipo = 'sine', vol = 0.14, t = 0, f2 = null } = {}) {
  const c = audio();
  if (!c || mudo) return;
  const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
  o.type = tipo; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dura);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dura);
  o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dura + 0.03);
}
const SONIDOS = {
  toque: () => nota(520, 0.07, { tipo: 'triangle', vol: 0.1 }),
  elige: () => nota(700, 0.06, { tipo: 'triangle', vol: 0.09 }),
  bien: () => { nota(660, 0.1, { tipo: 'triangle' }); nota(990, 0.16, { tipo: 'triangle', t: 0.09 }); },
  mal: () => nota(170, 0.28, { tipo: 'sawtooth', vol: 0.1, f2: 90 }),
  fuego: () => { nota(900, 0.38, { tipo: 'sawtooth', vol: 0.09, f2: 130 }); nota(1300, 0.26, { tipo: 'square', vol: 0.04, f2: 300, t: 0.05 }); },
  premio: () => [523, 659, 784, 1047].forEach((f, i) => nota(f, 0.14, { tipo: 'triangle', t: i * 0.08 })),
  campana: () => { nota(1320, 0.5, { vol: 0.12 }); nota(1980, 0.4, { vol: 0.05 }); },
  cae: () => nota(420, 0.12, { tipo: 'sine', vol: 0.12, f2: 180 }),
  tic: () => nota(880, 0.04, { tipo: 'square', vol: 0.045 }),
  sube: () => nota(440, 0.13, { tipo: 'sine', f2: 880 }),
  voltea: () => nota(300, 0.09, { tipo: 'triangle', vol: 0.08, f2: 520 }),
  gana: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => nota(f, 0.16, { tipo: 'triangle', t: i * 0.11 })),
  pierde: () => [392, 330, 262, 196].forEach((f, i) => nota(f, 0.2, { tipo: 'triangle', t: i * 0.14, vol: 0.12 })),
};
export function sonar(nombre) { pedidos.push(nombre); try { if (SONIDOS[nombre]) SONIDOS[nombre](); } catch (e) { /* sin sonido se juega igual */ } }
export const conSonido = () => !mudo;
export function alternarSonido() { mudo = !mudo; if (!mudo) sonar('toque'); return !mudo; }

// ---------------------------------------------------------------- el lienzo
// Ajusta el lienzo a la ventana. En un teléfono en vertical lo dibuja girado 90°.
export function ajustarLienzo(lienzo) {
  const tactil = matchMedia('(pointer: coarse)').matches;
  function medir() {
    const vw = window.innerWidth, vh = window.innerHeight, girado = vh > vw && tactil;
    const W = girado ? vh : vw, H = girado ? vw : vh;
    const s = Math.min(W / LIENZO.ancho, H / LIENZO.alto);
    const x = (W - LIENZO.ancho * s) / 2, y = (H - LIENZO.alto * s) / 2;
    lienzo.style.transform = (girado ? `translate(${vw}px, 0) rotate(90deg) ` : '') + `translate(${x}px, ${y}px) scale(${s})`;
    lienzo.dataset.girado = girado ? '1' : '0';
  }
  addEventListener('resize', medir);
  addEventListener('orientationchange', () => setTimeout(medir, 250));
  medir();
}

// ---------------------------------------------------------------- los carteles
const capaAviso = () => document.getElementById('capaAviso');
// La explicación antes de jugar: el nombre, tres pasos y uno o varios botones. Devuelve lo que se eligió.
export function explicar({ nombre, anfitrion, color, pasos, botones = [{ texto: 'Jugar', valor: true }] }) {
  return new Promise(res => {
    const capa = capaAviso();
    const caja = h('div', { class: 'cartel', style: `--quien:${color}` },
      h('p', { class: 'sobre', texto: anfitrion }),
      h('h2', { texto: nombre }),
      h('ol', { class: 'pasos' }, pasos.map(p => h('li', {}, h('span', { html: p })))),
      h('div', { class: 'botonera' + (botones.length > 2 ? ' tres' : '') }, botones.map((b, i) => h('button', { class: 'boton ' + (b.clase ?? (i ? 'celeste' : '')), type: 'button', 'data-valor': String(b.valor), html: b.texto,
        onclick: () => { sonar('toque'); capa.replaceChildren(); capa.hidden = true; res(b.valor); } }))));
    capa.replaceChildren(caja); capa.hidden = false;
  });
}
// El cartel del final: título, una frase, unas cifras y los botones «Otra vez» y «Probar otro juego».
export function terminar({ titulo, texto, cifras = [], gana = null, color }) {
  return new Promise(res => {
    const capa = capaAviso();
    sonar(gana === false ? 'pierde' : 'gana');
    const caja = h('div', { class: 'cartel final', style: `--quien:${color}` },
      h('h2', { texto: titulo }),
      texto ? h('p', { class: 'texto', html: texto }) : null,
      h('div', { class: 'cifras' }, cifras.map(([valor, rotulo]) => h('div', {}, h('b', { texto: String(valor) }), h('span', { texto: rotulo })))),
      h('div', { class: 'botonera' },
        h('button', { class: 'boton', type: 'button', 'data-valor': 'otra', texto: 'Otra vez', onclick: () => { sonar('toque'); capa.replaceChildren(); capa.hidden = true; res('otra'); } }),
        h('button', { class: 'boton claro', type: 'button', 'data-valor': 'menu', texto: 'Probar otro juego', onclick: () => { sonar('toque'); capa.replaceChildren(); capa.hidden = true; res('menu'); } })));
    capa.replaceChildren(caja); capa.hidden = false;
  });
}
export function cerrarCarteles() { const capa = capaAviso(); capa.replaceChildren(); capa.hidden = true; }

// Un letrero que sube y se va (puntos, «¡Pica!», «+2»…), en un punto del lienzo
export function saltar(raiz, texto, x, y, clase = '') {
  const e = h('div', { class: 'salta ' + clase, style: `left:${x}px;top:${y}px`, html: texto });
  raiz.append(e);
  setTimeout(() => e.remove(), 1300 / Math.min(VEL, 3));
  return e;
}
