// Lo que acompaña al duelo: el dibujo de las fichas de póker, los retratos de los tres que dan premio (el ángel, el
// tío Johnny y el diablo), los logros y la colección (lo que el jugador ya descubrió, guardado en su teléfono).
// Todo el arte de aquí está dibujado por código para este juego, menos la ilustración del tío Johnny, que es de Edgar
// (un personaje original de Ichiraku): si el archivo no está, se ve un retrato dibujado.
import { FICHAS } from './reglas.js';
import { ICONOS } from './iconos.js';

// UNA FICHA DE PÓKER: un disco de su color con ocho muescas claras en el borde, un aro punteado y su marca en el centro
// (un símbolo o un texto corto).
export function svgFicha(id, clase = '') {
  const f = FICHAS[id];
  if (!f) return '';
  const muescas = Array.from({ length: 8 }, (_, i) => `<rect x="21.4" y="1.3" width="5.2" height="7.4" rx="1.2" transform="rotate(${i * 45} 24 24)"/>`).join('');
  const ic = ICONOS[f.marca];
  const centro = ic ? `<g transform="translate(14.6 14.6) scale(0.783)" fill="${f.tinta}"${ic.huecos ? ' fill-rule="evenodd"' : ''}><path d="${ic.d}"/></g>`
    : `<text x="24" y="29.4" text-anchor="middle" font-family="Poppins, 'Arial Black', sans-serif" font-weight="900" font-size="14.5" fill="${f.tinta}">${f.marca}</text>`;
  return `<svg${clase ? ` class="${clase}"` : ''} viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.6" fill="${f.color}" stroke="#18244f" stroke-width="2.4"/><g fill="#FAF6F0" opacity=".94">${muescas}</g>`
    + `<circle cx="24" cy="24" r="14.8" fill="${f.color}" stroke="#18244f" stroke-width="1.6"/><circle cx="24" cy="24" r="12.3" fill="none" stroke="${f.tinta}" stroke-opacity=".5" stroke-width="1" stroke-dasharray="2.2 2.2"/>${centro}</svg>`;
}

// ---------------------------------------------------------------- los retratos
// El ángel y el diablo son dos dados con cara: uno blanco con aureola y alas, otro rojo con cuernos y cola.
const ANGEL = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="rtCielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD8FF"/><stop offset="1" stop-color="#EAF8FF"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#rtCielo)"/>
<g fill="#fff" opacity=".9"><ellipse cx="14" cy="84" rx="20" ry="9"/><ellipse cx="34" cy="92" rx="22" ry="9"/><ellipse cx="80" cy="88" rx="24" ry="10"/><ellipse cx="60" cy="96" rx="20" ry="8"/></g>
<g fill="#FFC928"><path d="M12 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M86 40l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z"/><path d="M80 12l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z"/></g>
<g fill="#fff" stroke="#2FB2E8" stroke-width="2.4" stroke-linejoin="round"><path d="M30 52C16 38 8 42 5 50c7 0 9 3 9 6-5 0-8 3-8 7 6-2 10 0 12 3-3 2-4 5-3 8 7-4 14-6 19-6z"/><path d="M70 52C84 38 92 42 95 50c-7 0-9 3-9 6 5 0 8 3 8 7-6-2-10 0-12 3 3 2 4 5 3 8-7-4-14-6-19-6z"/></g>
<ellipse cx="50" cy="21" rx="17" ry="5.4" fill="none" stroke="#FFC928" stroke-width="4.4"/><ellipse cx="50" cy="21" rx="17" ry="5.4" fill="none" stroke="#fff" stroke-width="1.2" opacity=".8"/>
<rect x="28" y="32" width="44" height="44" rx="10" fill="#fff" stroke="#18244f" stroke-width="3.6"/>
<g fill="#18244f"><circle cx="41" cy="51" r="4.4"/><circle cx="59" cy="51" r="4.4"/></g><g fill="#fff"><circle cx="42.6" cy="49.4" r="1.5"/><circle cx="60.6" cy="49.4" r="1.5"/></g>
<g fill="#EA5BA6" opacity=".45"><ellipse cx="35.5" cy="59" rx="4" ry="2.6"/><ellipse cx="64.5" cy="59" rx="4" ry="2.6"/></g>
<path d="M43 61c3.4 4.6 10.6 4.6 14 0" fill="none" stroke="#18244f" stroke-width="3" stroke-linecap="round"/></svg>`;
const DIABLO = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="rtNoche" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#5A1772"/><stop offset="1" stop-color="#170824"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#rtNoche)"/>
<g fill="#F38C32"><path d="M0 100V78c6 6 8-4 6-12 9 8 12 18 9 26 5-3 6-8 5-12 7 7 8 14 6 20z"/><path d="M100 100V74c-7 7-8-3-6-10-9 8-13 18-10 27-5-3-6-8-5-12-7 7-8 14-6 21z"/></g>
<g fill="#FFC928"><path d="M4 100V88c4 4 5-2 4-6 5 5 7 11 5 18z"/><path d="M96 100V86c-4 4-5-2-4-6-5 5-7 12-5 20z"/></g>
<path d="M72 66c14 2 18 12 10 20-5 5-13 4-15-2" fill="none" stroke="#18244f" stroke-width="7" stroke-linecap="round"/><path d="M72 66c14 2 18 12 10 20-5 5-13 4-15-2" fill="none" stroke="#C8253B" stroke-width="3.4" stroke-linecap="round"/>
<path d="M60 84l9-8 2 11z" fill="#C8253B" stroke="#18244f" stroke-width="2.4" stroke-linejoin="round"/>
<g fill="#FFC928" stroke="#18244f" stroke-width="3" stroke-linejoin="round"><path d="M33 36C28 26 29 18 35 12c1 9 5 14 11 19z"/><path d="M67 36C72 26 71 18 65 12c-1 9-5 14-11 19z"/></g>
<rect x="28" y="30" width="44" height="44" rx="10" fill="#C8253B" stroke="#18244f" stroke-width="3.6"/>
<g fill="#FFE94A" stroke="#18244f" stroke-width="2"><path d="M34 46l13 5c-1 5-5 7-9 6-4-1-6-6-4-11z"/><path d="M66 46l-13 5c1 5 5 7 9 6 4-1 6-6 4-11z"/></g><g fill="#18244f"><ellipse cx="41.5" cy="52" rx="1.6" ry="3.2"/><ellipse cx="58.5" cy="52" rx="1.6" ry="3.2"/></g>
<path d="M38 61c6 8 18 8 24 0z" fill="#18244f"/><g fill="#fff"><path d="M41 61.2l2.6 4 2.6-4z"/><path d="M53.8 61.2l2.6 4 2.6-4z"/></g></svg>`;
// El retrato de reserva del tío Johnny (si no está su ilustración): un dado con lentes oscuros, melena rubia y corbata roja.
const JOHNNY = `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="#DCEBFF"/>
<path d="M22 44C18 24 34 10 52 12c16 2 28 14 26 34l6 30-12-8-4 10-10-34z" fill="#F5BE14" stroke="#18244f" stroke-width="3.4" stroke-linejoin="round"/>
<path d="M18 100c2-16 14-24 32-24s30 8 32 24z" fill="#1B2D6B" stroke="#18244f" stroke-width="3.4"/><path d="M44 76h12l-2 8 4 14H42l4-14z" fill="#E5392B" stroke="#18244f" stroke-width="2.6" stroke-linejoin="round"/>
<rect x="28" y="28" width="44" height="44" rx="10" fill="#FBE3CC" stroke="#18244f" stroke-width="3.6"/>
<path d="M30 44h40v7c0 5-4 8-9 8s-8-3-9-8h-4c-1 5-4 8-9 8s-9-3-9-8z" fill="#18244f"/><path d="M34 47l8-1" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
<path d="M38 62c5 7 19 7 24 0z" fill="#fff" stroke="#18244f" stroke-width="2.6" stroke-linejoin="round"/>
<path d="M26 34c6-12 18-18 32-14 8 2 14 8 16 16-10-6-22-8-34-6-6 1-10 2-14 4z" fill="#F5BE14" stroke="#18244f" stroke-width="3" stroke-linejoin="round"/></svg>`;
let hayFoto = null;                                 // ¿está la ilustración de Johnny? (se sabe poco después de abrir el juego)
if (typeof Image !== 'undefined') { const prueba = new Image(); prueba.onload = () => { hayFoto = true; }; prueba.onerror = () => { hayFoto = false; }; prueba.src = 'arte/johnny.webp'; }
// El retrato de uno de los tres: 'angel', 'johnny' o 'diablo'.
export function retrato(quien) {
  if (quien === 'angel') return ANGEL;
  if (quien === 'diablo') return DIABLO;
  return hayFoto === false ? JOHNNY : '<img src="arte/johnny.webp" alt="" draggable="false">';
}
export const conFoto = () => hayFoto;

// ---------------------------------------------------------------- los logros y la colección
// Metas pequeñas que se cumplen jugando: dan ganas de probar otra manera de ganar, sin prisa y sin castigo por no entrar.
export const LOGROS = {
  primera: { nombre: 'Primera victoria', como: 'Gana una ronda' },
  unaMano: { nombre: 'De una sola mano', como: 'Vence a la rival con 1 jugada' },
  brutal: { nombre: 'Golpe brutal', como: 'Quítale media vida de un golpe' },
  cien: { nombre: 'Tres cifras', como: 'Una jugada de 100 o más' },
  jefa: { nombre: 'Cazajefas', como: 'Vence a una jefa' },
  color: { nombre: 'Escalera de color', como: 'Arma una escalera de color' },
  poker: { nombre: 'Póker', como: 'Lanza 4 iguales' },
  cinco: { nombre: 'Mochila llena', como: 'Lleva 5 objetos a la vez' },
  ahorro: { nombre: 'Ahorrador', como: 'Junta 20 de oro' },
  tres: { nombre: 'Un trato es un trato', como: 'Acepta un premio de cada uno de los tres' },
  cargado: { nombre: 'Dado cargado', como: 'Pon 2 habilidades en un mismo dado' },
  campeon: { nombre: 'GG', como: 'Gana la partida entera' },
};
// Lo que el jugador lleva descubierto, guardado en su teléfono: los objetos, los dados especiales y las fichas que ya
// tuvo, sus logros, sus marcas (la ronda más lejana, su golpe y su jugada más fuertes) y lo que ya le explicó la rival.
// Si el teléfono no deja guardar, el juego sigue igual: solo que no recuerda.
export function crearColeccion(clave = 'dados-coleccion') {
  let c = { objetos: [], dados: [], fichas: [], logros: [], tratos: [], lecciones: [], partidas: 0, victorias: 0, ronda: 0, golpe: 0, jugada: 0 };
  try { const g = JSON.parse(localStorage.getItem(clave) || 'null'); if (g && typeof g === 'object') for (const k of Object.keys(c)) if (typeof g[k] === typeof c[k] && Array.isArray(g[k]) === Array.isArray(c[k])) c[k] = g[k]; } catch (e) {}
  const guardar = () => { try { localStorage.setItem(clave, JSON.stringify(c)); } catch (e) {} };
  const sumar = (clase, id) => { if (!Array.isArray(c[clase]) || c[clase].includes(id)) return false; c[clase].push(id); guardar(); return true; };
  return {
    datos: () => c,
    // apunta algo como descubierto ('objetos', 'dados', 'fichas', 'tratos', 'lecciones'); devuelve si era nuevo
    visto: sumar,
    tiene: (clase, id) => Array.isArray(c[clase]) && c[clase].includes(id),
    logro: id => (LOGROS[id] ? sumar('logros', id) : false),
    // una marca nueva, si supera la anterior ('ronda', 'golpe', 'jugada'); devuelve si la superó
    marca: (que, n) => { if (!(n > (c[que] || 0))) return false; c[que] = n; guardar(); return true; },
    cuenta: que => { c[que] = (c[que] || 0) + 1; guardar(); },
  };
}
