// La portada de idol (Edgar, 21/12: eligió la «A · Portada de idol» de la página «Mi perfil personalizable»). Arriba de Mi
// perfil, en vez del carnet chico: su fondo, su avatar en el marco de su nivel (con su accesorio), su nombre en su color (con
// su efecto), el nivel, la barra de experiencia y sus tokens, su frase en un globo, su estado del día, los 3 datos que eligió,
// la vitrina de 3 logros, su mascota (salta cuando cumple una misión), sus corazones y sus últimos regalos, y «Personalizar».
// En el teléfono va compacta (las secciones se ven sin bajar); en la tablet de pie, más grande; en la caja acostada, en la
// barra de la izquierda. «Personalizar» dice cómo se consigue cada cosa: gratis, con su nivel (candado y la experiencia que
// falta), con tokens (precio y confirmación), de temporada o de la Top maid del mes.
// Al tocar el nombre de una compañera en el Top maid se abre su portada, solo para mirar: le puede dejar un corazón (1 al día)
// o regalarle un sticker (2 tokens, 3 al día). Solo dibujos, nunca fotos; lo ve el equipo en las tablets.
// Funciona con supabase/carnet.sql (pos_carnets trae «portada»). Si la base todavía no lo tiene, todo sigue como antes: el
// carnet de siempre (pos-carnet.js).
"use strict";
var PORTADA = { visitas: {}, viendo: null, modo: "", desde: "", saltar: false, sub: "portada", ocupado: false, compra: null, regaloSel: null, eligiendo: false, hechas: null };
var PT_VISITA_MS = 60000;   // la portada de una compañera se vuelve a pedir si pasó más de un minuto

// ---------------------------------------------------------------- Los dibujos (como los 8 avatares: colores planos y borde azul noche)
var PT_T = '#1B2D6B';
var PT_CUERPO = '<path d="M12.5 45c-1.6-7.5 1.6-13.6 6.5-16h10c4.9 2.4 8.1 8.5 6.5 16z" fill="%C" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>';
var PT_CACHETES = '<circle cx="15.6" cy="21.6" r="1.7" fill="#EA5BA6" opacity=".55"/><circle cx="32.4" cy="21.6" r="1.7" fill="#EA5BA6" opacity=".55"/>';
var PT_OJOS = '<circle cx="19.4" cy="17.6" r="1.9" fill="#1B2D6B"/><circle cx="28.6" cy="17.6" r="1.9" fill="#1B2D6B"/><circle cx="20" cy="17" r=".6" fill="#fff"/><circle cx="29.2" cy="17" r=".6" fill="#fff"/>';
var PT_MASCOTA = {
  gato: '<path d="M34.5 41c5.5.5 9-3 7.5-8.5" fill="none" stroke="#1B2D6B" stroke-width="2.4" stroke-linecap="round"/>' + PT_CUERPO.replace("%C", "#C9D3F0") +
    '<path d="M19.5 44.4c0-4.6 2-7.4 4.5-7.4s4.5 2.8 4.5 7.4z" fill="#fff"/>' +
    '<path d="M14 12.5L13 3l8.6 5.6zM34 12.5L35 3l-8.6 5.6z" fill="#C9D3F0" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M15 9.6l-.8-3.4 2.8 1.8zM33 9.6l.8-3.4-2.8 1.8z" fill="#F6A6C6"/>' +
    '<circle cx="24" cy="18" r="11.2" fill="#C9D3F0" stroke="#1B2D6B" stroke-width="2.4"/>' +
    '<path d="M21 8.6l.8 2.6M24 7.6v2.8M27 8.6l-.8 2.6" stroke="#8E9BC4" stroke-width="1.8" stroke-linecap="round"/>' +
    '<ellipse cx="24" cy="23.4" rx="5.4" ry="3.6" fill="#fff"/>' + PT_OJOS +
    '<path d="M22.6 21.8h2.8L24 23.4z" fill="#EA5BA6"/><path d="M21.6 24.6q1.2 1 2.4 0 1.2 1 2.4 0" fill="none" stroke="#1B2D6B" stroke-width="1.5" stroke-linecap="round"/>' + PT_CACHETES,
  perrito: '<path d="M35 37.5c4.5-.6 7-4 6-8" fill="none" stroke="#1B2D6B" stroke-width="2.4" stroke-linecap="round"/>' + PT_CUERPO.replace("%C", "#F7E3C0") +
    '<path d="M18 44.6v-3.4M30 44.6v-3.4" stroke="#1B2D6B" stroke-width="1.8" stroke-linecap="round"/>' +
    '<circle cx="24" cy="18" r="11.2" fill="#F7E3C0" stroke="#1B2D6B" stroke-width="2.4"/><circle cx="28.8" cy="16.8" r="3.8" fill="#E9A85B"/>' +
    '<path d="M14.6 10.4c-4.6.4-7.4 6.8-5.4 12.6 2.2 1.4 4.6.4 5.8-2z" fill="#C99A5B" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M33.4 10.4c4.6.4 7.4 6.8 5.4 12.6-2.2 1.4-4.6.4-5.8-2z" fill="#C99A5B" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' + PT_OJOS +
    '<ellipse cx="24" cy="21.8" rx="2.4" ry="1.7" fill="#1B2D6B"/><path d="M24 23.4v1.4M21.4 25q2.6 1.8 5.2 0" fill="none" stroke="#1B2D6B" stroke-width="1.5" stroke-linecap="round"/>' +
    '<path d="M23 25.6h2v1.4a1 1 0 0 1-2 0z" fill="#EA5BA6"/>' + PT_CACHETES,
  conejo: '<circle cx="36" cy="40.5" r="3.4" fill="#fff" stroke="#1B2D6B" stroke-width="2.2"/>' + PT_CUERPO.replace("%C", "#fff") +
    '<path d="M18.4 12.5C15.2 7.5 15.4 1.6 18.4 1.6s4.4 5.2 3.9 10.9zM29.6 12.5c3.2-5 3-10.9 0-10.9s-4.4 5.2-3.9 10.9z" fill="#fff" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M18.7 10.2c-1.4-3-1.3-6.2.1-6.4 1.4 0 2 3 1.8 6.4zM29.3 10.2c1.4-3 1.3-6.2-.1-6.4-1.4 0-2 3-1.8 6.4z" fill="#F6A6C6"/>' +
    '<circle cx="24" cy="18.6" r="11" fill="#fff" stroke="#1B2D6B" stroke-width="2.4"/>' + PT_OJOS.replace(/cy="17\.6"/g, 'cy="18.4"').replace(/cy="17"/g, 'cy="17.8"') +
    '<path d="M22.8 22h2.4L24 23.4z" fill="#EA5BA6"/><path d="M22.2 24.4q.9.9 1.8 0 .9.9 1.8 0" fill="none" stroke="#1B2D6B" stroke-width="1.5" stroke-linecap="round"/>' +
    '<path d="M19 44.6v-3.2M29 44.6v-3.2" stroke="#1B2D6B" stroke-width="1.8" stroke-linecap="round"/>' + PT_CACHETES.replace(/cy="21\.6"/g, 'cy="22.4"'),
  panda: '<circle cx="15" cy="9.6" r="4.8" fill="#1B2D6B"/><circle cx="33" cy="9.6" r="4.8" fill="#1B2D6B"/>' + PT_CUERPO.replace("%C", "#fff") +
    '<path d="M14.6 31.2c-2.6 3-3.2 7.4-1.8 10.6l4.8-.4c-.4-3.4.4-6.6 2.2-9z" fill="#1B2D6B"/><path d="M33.4 31.2c2.6 3 3.2 7.4 1.8 10.6l-4.8-.4c.4-3.4-.4-6.6-2.2-9z" fill="#1B2D6B"/>' +
    '<circle cx="24" cy="18" r="11.4" fill="#fff" stroke="#1B2D6B" stroke-width="2.4"/>' +
    '<ellipse cx="19" cy="18" rx="3.4" ry="4.4" transform="rotate(28 19 18)" fill="#1B2D6B"/><ellipse cx="29" cy="18" rx="3.4" ry="4.4" transform="rotate(-28 29 18)" fill="#1B2D6B"/>' +
    '<circle cx="19.6" cy="17.4" r="1.3" fill="#fff"/><circle cx="28.4" cy="17.4" r="1.3" fill="#fff"/>' +
    '<ellipse cx="24" cy="22.6" rx="2" ry="1.4" fill="#1B2D6B"/><path d="M22.4 24.6q1.6 1.2 3.2 0" fill="none" stroke="#1B2D6B" stroke-width="1.5" stroke-linecap="round"/>' + PT_CACHETES.replace(/cy="21\.6"/g, 'cy="23.4"'),
  pinguino: '<path d="M11.6 24.5c-3.6 3-5 7.6-4 11 2.8-.6 4.6-2.6 4.6-5M36.4 24.5c3.6 3 5 7.6 4 11-2.8-.6-4.6-2.6-4.6-5" fill="#1B2D6B" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<ellipse cx="19.4" cy="44.8" rx="3.8" ry="1.9" fill="#F38C32" stroke="#1B2D6B" stroke-width="1.8"/><ellipse cx="28.6" cy="44.8" rx="3.8" ry="1.9" fill="#F38C32" stroke="#1B2D6B" stroke-width="1.8"/>' +
    '<path d="M24 4.2c-8.2 0-12.8 7-12.8 15.8v13.2c0 6.8 5 11.4 12.8 11.4s12.8-4.6 12.8-11.4V20c0-8.8-4.6-15.8-12.8-15.8z" fill="#1B2D6B" stroke="#1B2D6B" stroke-width="2.4"/>' +
    '<path d="M24 11.4c-5 0-8.6 3.6-8.6 8.4 0 2.4 1 4.2 2.2 5.4-1.2 2.4-1.8 5-1.8 7.6 0 6 3.6 9.4 8.2 9.4s8.2-3.4 8.2-9.4c0-2.6-.6-5.2-1.8-7.6 1.2-1.2 2.2-3 2.2-5.4 0-4.8-3.6-8.4-8.6-8.4z" fill="#fff"/>' +
    '<circle cx="20.4" cy="18.4" r="1.9" fill="#1B2D6B"/><circle cx="27.6" cy="18.4" r="1.9" fill="#1B2D6B"/><circle cx="21" cy="17.8" r=".6" fill="#fff"/><circle cx="28.2" cy="17.8" r=".6" fill="#fff"/>' +
    '<path d="M21.4 21.6h5.2L24 24.8z" fill="#F38C32" stroke="#1B2D6B" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<circle cx="17.4" cy="22.4" r="1.6" fill="#EA5BA6" opacity=".55"/><circle cx="30.6" cy="22.4" r="1.6" fill="#EA5BA6" opacity=".55"/>',
  zorro: '<path d="M33.5 42.5c6.5 1.5 11.5-2.5 10.5-9.5-.6-4.2-4.6-6.6-8-4.4 2 3 1.2 7.4-3 9.4" fill="#F38C32" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M41.6 29.2c2.4 1.4 3 4.4 2.2 6.8-1-1.6-2.6-2.6-4.6-2.8z" fill="#fff"/>' + PT_CUERPO.replace("%C", "#F38C32") +
    '<path d="M19.5 44.4c0-4.6 2-7.4 4.5-7.4s4.5 2.8 4.5 7.4z" fill="#fff"/>' +
    '<path d="M13.8 13.4L12.2 2.2l9.4 6.8zM34.2 13.4l1.6-11.2-9.4 6.8z" fill="#F38C32" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M14.1 8.4l-.6-3.8 3.2 2.4zM33.9 8.4l.6-3.8-3.2 2.4z" fill="#1B2D6B"/>' +
    '<circle cx="24" cy="18" r="11.2" fill="#F38C32" stroke="#1B2D6B" stroke-width="2.4"/>' +
    '<path d="M13.6 19.6c3.2.2 7 2.2 10.4 6 3.4-3.8 7.2-5.8 10.4-6-.8 4.8-5.2 9.2-10.4 9.2s-9.6-4.4-10.4-9.2z" fill="#fff"/>' + PT_OJOS +
    '<ellipse cx="24" cy="24.4" rx="1.9" ry="1.4" fill="#1B2D6B"/>' + PT_CACHETES.replace(/cy="21\.6"/g, 'cy="22.8"')
};
var PT_MASCOTA_TXT = { gato: "Gato", perrito: "Perrito", conejo: "Conejo", panda: "Panda", pinguino: "Pingüino", zorro: "Zorro" };
// Los accesorios se dibujan sobre el marco del avatar (un cuadro de 64 × 64; pueden salirse por arriba)
var PT_ACC = {
  lazo: '<g transform="rotate(18 50 10)"><path d="M50 10l-11-7v14zM50 10l11-7v14z" fill="#EA5BA6" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<circle cx="50" cy="10" r="3.6" fill="#EC6EA0" stroke="#1B2D6B" stroke-width="2.2"/></g>',
  flor: '<g transform="translate(11 10)" stroke="#1B2D6B" stroke-width="1.8"><g fill="#F6A6C6"><circle cy="-6.2" r="4.6"/><circle cx="5.9" cy="-1.9" r="4.6"/>' +
    '<circle cx="3.6" cy="5" r="4.6"/><circle cx="-3.6" cy="5" r="4.6"/><circle cx="-5.9" cy="-1.9" r="4.6"/></g><circle r="3.4" fill="#FFC928"/></g>',
  gafas: '<g stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"><path d="M30.6 9.6h2.8" fill="none" stroke-width="2.6"/>' +
    '<rect x="16" y="3.4" width="14.6" height="11.6" rx="5.4" fill="#EA5BA6"/><rect x="33.4" y="3.4" width="14.6" height="11.6" rx="5.4" fill="#EA5BA6"/></g>' +
    '<path d="M19.4 7.2l3.6-1.6M36.8 7.2l3.6-1.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>',
  bufanda: '<path d="M8.6 47.6c14.4 9 32.4 9 46.8 0l2.8 7.2c-16.4 10.4-36 10.4-52.4 0z" fill="#2FB2E8" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M20 54.2l-1 5.4M32 55.8v5.8M44 54.2l1 5.4" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path d="M41.4 57.6l2 10.4 6.6-1.4-2.8-10.4" fill="#2FB2E8" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>',
  audifonos: '<path d="M6 31C6-5 58-5 58 31" fill="none" stroke="#1B2D6B" stroke-width="7" stroke-linecap="round"/>' +
    '<path d="M6 31C6-5 58-5 58 31" fill="none" stroke="#EA5BA6" stroke-width="3.2" stroke-linecap="round"/>' +
    '<rect x="-1" y="26" width="12" height="18" rx="5.4" fill="#EA5BA6" stroke="#1B2D6B" stroke-width="2.2"/><rect x="53" y="26" width="12" height="18" rx="5.4" fill="#EA5BA6" stroke="#1B2D6B" stroke-width="2.2"/>' +
    '<path d="M3 31v8M61 31v8" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>',
  gorro_chef: '<path d="M19.6 12.4c-5-1-7.2-7-3.2-10.4 2.4-2 5.4-1.6 7 .2C24.6-3 28.2-4.6 32-4.6s7.4 1.6 8.6 4.8c1.6-1.8 4.6-2.2 7-.2 4 3.4 1.8 9.4-3.2 10.4z" fill="#fff" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<rect x="18.6" y="9.8" width="26.8" height="7.6" rx="2" fill="#fff" stroke="#1B2D6B" stroke-width="2.2"/>' +
    '<path d="M25.6 3.6v5M32 2.2v6.4M38.4 3.6v5" stroke="#1B2D6B" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>',
  gorro_navidad: '<path d="M15 14.5C19 2.4 31-5.4 46-2.6l-4.4 11.4z" fill="#E8434F" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M11.4 12c11.2-4.2 25.4-4.8 36.6-1.4l-1.4 7.8c-11.2-3.2-23.4-2.8-33.8 1.2z" fill="#fff" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<circle cx="47" cy="-2.4" r="5.2" fill="#fff" stroke="#1B2D6B" stroke-width="2.2"/>',
  corona: '<path d="M17.4 14l-3.4-16.6 10 8.4L32-6.4l7.4 12 10-8.4L46.6 14z" fill="#FFC928" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<circle cx="32" cy="7.2" r="2.8" fill="#EA5BA6" stroke="#1B2D6B" stroke-width="1.4"/><circle cx="22.4" cy="9" r="1.9" fill="#2FB2E8"/><circle cx="41.6" cy="9" r="1.9" fill="#2FB2E8"/>'
};
var PT_ACC_TXT = { lazo: "Lazo", flor: "Flor", gafas: "Gafas", bufanda: "Bufanda", audifonos: "Audífonos", gorro_chef: "Gorrito de chef",
                   gorro_navidad: "Gorro navideño", corona: "Corona de la Top maid" };
// Los stickers de regalo (los dibujos de siempre, más una estrella, un corazón y una flor de sakura)
var PT_PETALO = '<path d="M24 24c-5-4-6.2-12.6-2.4-17.4L24 9.4l2.4-2.8C30.2 11.4 29 20 24 24z"/>';
var PT_STICKER = {
  estrella: '<path d="M24 3.6l6 13.2 14.4 1.6-10.7 9.8 3.1 14.2L24 35.2l-12.8 7.2 3.1-14.2L3.6 18.4l14.4-1.6z" fill="#FFC928" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M16.6 20.6l3.6-.4" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>',
  corazon: '<path d="M24 42S5.5 31 5.5 17.6C5.5 11.2 10 7 15.6 7c3.7 0 6.6 2 8.4 5 1.8-3 4.7-5 8.4-5 5.6 0 10.1 4.2 10.1 10.6C42.5 31 24 42 24 42z" fill="#EA5BA6" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M11.6 16c.6-2.4 2.4-3.8 4.6-4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>',
  onigiri: CN_AVA.onigiri, boba: CN_AVA.boba, dango: CN_AVA.dango, taiyaki: CN_AVA.taiyaki, ramen: CN_AVA.ramen,
  sakura: '<g fill="#F6A6C6" stroke="#1B2D6B" stroke-width="2.2" stroke-linejoin="round">' + [0, 72, 144, 216, 288].map(function (a) {
    return '<g transform="rotate(' + a + ' 24 24)">' + PT_PETALO + "</g>"; }).join("") + '</g><circle cx="24" cy="24" r="4.2" fill="#FFC928" stroke="#1B2D6B" stroke-width="2"/>'
};
var PT_STICKER_TXT = { estrella: "Estrella", corazon: "Corazón", onigiri: "Onigiri", boba: "Boba", dango: "Dango", taiyaki: "Taiyaki", ramen: "Ramen", sakura: "Sakura" };
var PT_STICKER_UN = { estrella: "una estrella", corazon: "un corazón", onigiri: "un onigiri", boba: "un boba", dango: "un dango", taiyaki: "un taiyaki", ramen: "un ramen", sakura: "una flor de sakura" };
// Los íconos de la portada (de línea, como los de Mi perfil)
var PT_IC = {
  corazon: '<path d="M12 20.4s-8.4-5-8.4-11.2C3.6 6.2 5.7 4.4 8.2 4.4c1.7 0 3 .9 3.8 2.3.8-1.4 2.1-2.3 3.8-2.3 2.5 0 4.6 1.8 4.6 4.8 0 6.2-8.4 11.2-8.4 11.2z"/>',
  regalo: '<rect x="4" y="10.5" width="16" height="9.5" rx="1.6"/><path d="M3 7.2h18v3.3H3zM12 7.2V20M12 7.2C10.6 4.4 7.4 3.6 6.9 5.6 6.5 7.2 12 7.2 12 7.2zM12 7.2c1.4-2.8 4.6-3.6 5.1-1.6.4 1.6-5.1 1.6-5.1 1.6z"/>',
  ojo: '<path d="M2.5 12s3.6-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.6 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'
};
function ptIc(k, cls) { return '<svg class="pt-ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PT_IC[k] + "</svg>"; }
function ptCorazonLleno() { return '<svg class="pt-ic pt-lleno" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.4s-8.4-5-8.4-11.2C3.6 6.2 5.7 4.4 8.2 4.4c1.7 0 3 .9 3.8 2.3.8-1.4 2.1-2.3 3.8-2.3 2.5 0 4.6 1.8 4.6 4.8 0 6.2-8.4 11.2-8.4 11.2z" fill="#EA5BA6" stroke="#1B2D6B" stroke-width="1.8" stroke-linejoin="round"/></svg>'; }

// ---------------------------------------------------------------- Lo que se puede elegir
var PT_ESTADO = { energia: ["Con energía", "#F38C32"], aprendiendo: ["Aprendiendo", "#2FB2E8"], top: ["Voy por el Top", "#FFC928"], tranquila: ["Tranquila", "#9BD08A"],
                  feliz: ["Feliz", "#EA5BA6"], hambre: ["Con hambre de ventas", "#E9A85B"], concentrada: ["Concentrada", "#1B2D6B"], lista: ["Lista para servir", "#EC6EA0"],
                  cumple: ["De cumple", "#EA5BA6"] };
var PT_ESTADOS = ["energia", "aprendiendo", "top", "tranquila", "feliz", "hambre", "concentrada", "lista"];
var PT_DATOS = { mesas: ["Mesas atendidas", "mesas"], estrellas: ["Estrellas de clientes", "estrellas"], dias: ["Días en el equipo", "días aquí"],
                 racha: ["Racha de misiones", "días de racha"], plato: ["Plato que más vende (este mes)", "más vende"], logros: ["Logros ganados", "logros"],
                 favorito: ["Plato favorito", "favorito"] };
var PT_DATOS_ORDEN = ["mesas", "estrellas", "logros", "dias", "racha", "plato", "favorito"];
var PT_MARCO = { noche: "Azul noche", plata: "Plata", oro: "Oro", arcoiris: "Arcoíris", dorado: "Dorado que brilla" };
var PT_MARCO_NIVEL = ["base", "noche", "plata", "oro", "arcoiris", "dorado"];
var PT_EFECTO = { contorno: "Contorno", arcoiris: "Arcoíris", dorado: "Dorado" };
var PT_FONDO = { puntos: "Puntos", rayas: "Rayas", cuadros: "Cuadros", estrellas: "Estrellas", sakura: "Sakura", olas: "Olas", tokio: "Noche de Tokio",
                 atardecer: "Atardecer", jardin: "Jardín japonés", neon: "Neón", navidad: "Navidad" };
var PT_SUBS = [["portada", "Fondo"], ["avatar", "Avatar"], ["nombre", "Nombre"], ["sobre", "Sobre ti"], ["datos", "Datos"], ["mascota", "Mascota"]];
var PT_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];

// ---------------------------------------------------------------- Lo que manda la base
// ¿La base ya manda la portada? (si no, Mi perfil sigue con el carnet de siempre)
function portadaHay() { return !!(typeof CARNET !== "undefined" && CARNET.hay && CARNET.portada && U); }
function portadaSalir() {
  PORTADA.visitas = {}; PORTADA.viendo = null; PORTADA.modo = ""; PORTADA.saltar = false; PORTADA.sub = "portada"; PORTADA.ocupado = false;
  PORTADA.compra = null; PORTADA.regaloSel = null; PORTADA.eligiendo = false; PORTADA.hechas = null; PORTADA.saltaIni = 0;
  var d = $("portadaDlg"); if (d && d.open) d.close();
  var p = $("perfilDlg"); if (p) p.classList.remove("con-portada");
}
// La suya: lo del carnet, lo de su portada (corazones, regalos y datos) y lo de mis_estado (nivel, experiencia, tokens, mesas, estrellas y logros)
function portadaMia() {
  var e = (typeof SHIBU !== "undefined" && SHIBU.est) || {}, es = e.estrellas || {}, c = carnetMio() || {}, p = CARNET.portada || {};
  var dv = Object.assign({}, p.datos_val || {});
  if (es.mesas != null) dv.mesas = es.mesas;
  if (es.total != null) dv.estrellas = es.total;
  if (e.logros && e.logros.ganados != null) dv.logros = e.logros.ganados;
  dv.favorito = c.plato || dv.favorito || null;
  return { id: U.id, nombre: String(e.nombre || (U && U.name) || ""), c: c, nivel: Number(es.nivel) || 0, nivelNombre: es.nombre || "",
           xp: Number(es.xp) || 0, sig: es.siguiente, tokens: Number(e.puntos) || 0, frase: c.frase || "", datos: dv,
           corazones: Number(p.corazones) || 0, regalos: p.regalos || [], vitrina: portadaVitrinaMia(c), propia: true };
}
// Los nombres de lo que tiene en la vitrina (los de la base; lo recién elegido, de «Personalizar»)
function portadaVitrinaMia(c) {
  var conocidos = {}, d = CARNET.det || {};
  ((CARNET.portada || {}).vitrina || []).forEach(function (x) { conocidos[x.k] = x; });
  (d.logros || []).forEach(function (x) { conocidos[x.k] = conocidos[x.k] || x; });
  return (c.vitrina || []).map(function (k) {
    if (conocidos[k]) return conocidos[k];
    if (String(k).indexOf("pin_") === 0) return { k: k, nombre: CN_PIN_TXT[String(k).slice(4)] || "Pin" };
    return null;
  }).filter(Boolean).filter(function (x) { return String(x.k).indexOf("tit_") !== 0 || (CARNET.det && CARNET.det.con_titulos); });
}
// La de una compañera (pos_portada)
function portadaDeVisita(d) {
  var p = d.portada || {};
  return { id: d.id, nombre: String(d.corto || d.nombre || ""), c: d, nivel: Number(d.nivel) || 0, nivelNombre: d.nivel_nombre || "", xp: Number(d.xp) || 0,
           sig: d.siguiente, tokens: null, frase: d.frase || "", datos: p.datos_val || {}, corazones: Number(p.corazones) || 0, regalos: p.regalos || [],
           vitrina: p.vitrina || [], propia: !!(d.visita && d.visita.propia), visita: true };
}

// ---------------------------------------------------------------- La portada (la suya, en Mi perfil; la de una compañera, en su ventana)
function portadaMarco(c, nivel) {
  var m = c && c.marco && PT_MARCO[c.marco] ? c.marco : PT_MARCO_NIVEL[Math.max(0, Math.min(5, Number(nivel) || 0))];
  return m;
}
function portadaColor(c) { var col = CN_COLOR[(c && c.color) || "rosa"] || CN_COLOR.rosa; return col[1]; }
// El avatar en su marco, con su accesorio (y la torta en su cumpleaños)
function portadaAvatar(p, cls) {
  var c = p.c || {}, ini = esc(String(p.nombre || "?").trim().charAt(0).toUpperCase() || "?"), cara;
  if (c.avatar && CN_AVA[c.avatar]) cara = '<span class="pt-cara' + (c.dorado ? " oro" : "") + '">' + cnSvg(c.dorado ? cnOro(CN_AVA[c.avatar]) : CN_AVA[c.avatar], "0 0 48 48") + "</span>";
  else cara = '<span class="pt-cara pt-ini" style="background:' + portadaColor(c) + ";color:" + ((CN_COLOR[c.color || "rosa"] || CN_COLOR.rosa)[2]) + '">' + ini + "</span>";
  var acc = c.accesorio && PT_ACC[c.accesorio] ? '<svg class="pt-acc pt-acc-' + c.accesorio + '" viewBox="0 0 64 64" aria-hidden="true">' + PT_ACC[c.accesorio] + "</svg>" : "";
  var m = portadaMarco(c, p.nivel);
  return '<span class="pt-marco pt-m-' + m + (cls ? " " + cls : "") + '">' + cara + acc +
    (c.cumple_hoy ? '<span class="pt-torta" title="Hoy es su cumpleaños">' + cnSvg(CN_IC.torta, "0 0 24 24") + "</span>" : "") + "</span>";
}
function portadaMascotaHtml(p, salta) {
  var c = p.c || {}; if (!c.mascota || !PT_MASCOTA[c.mascota]) return "";
  // (si la portada se vuelve a dibujar mientras salta, el salto sigue donde iba: no vuelve a empezar ni se corta)
  var va = salta && PORTADA.saltaIni ? Math.max(0, Date.now() - PORTADA.saltaIni) : 0;
  return '<span class="pt-mascota' + (salta ? " salta" : "") + '"' + (va ? ' style="animation-delay:-' + va + 'ms"' : "") + ' role="img" aria-label="' + esc((p.propia ? "Tu mascota: " : "Su mascota: ") + (PT_MASCOTA_TXT[c.mascota] || "")) + '">' +
    cnSvg(PT_MASCOTA[c.mascota], "0 0 48 48") + "</span>";
}
function portadaNombreHtml(p) {
  var c = p.c || {}, ef = c.efecto && PT_EFECTO[c.efecto] ? " pt-ef-" + c.efecto : "", col = portadaColor(c);
  return '<b class="pt-nombre' + ef + (c.color === "imo" ? " claro" : "") + (c.color === "noche" ? " oscuro" : "") + '" style="--pt-col:' + col + '" data-txt="' + esc(p.nombre) + '">' + esc(p.nombre) + "</b>";
}
function portadaEstadoHtml(p) {
  var k = (p.c || {}).estado; if (!k || !PT_ESTADO[k]) return "";
  return '<span class="pt-estado" style="--c:' + PT_ESTADO[k][1] + '">' + (k === "cumple" ? '<span class="pt-est-torta">' + cnSvg(CN_IC.torta, "0 0 24 24") + "</span>" : "<i></i>") +
    esc(PT_ESTADO[k][0]) + "</span>";
}
function portadaNivelHtml(p) {
  var sig = Number(p.sig) || 0, pct = sig ? Math.max(0, Math.min(100, Math.round(p.xp / sig * 100))) : 100;
  return '<div class="pt-nivel"><span class="pt-nv">Nv ' + p.nivel + (p.nivelNombre ? '<span class="pt-nv-nom"> · ' + esc(p.nivelNombre) + "</span>" : "") + "</span>" +
    '<span class="pt-xp" role="img" aria-label="' + esc(sig ? p.xp + " de " + sig + " de experiencia para el nivel " + (p.nivel + 1) : p.xp + " de experiencia, nivel máximo") + '"><i style="width:' + pct + '%"></i></span>' +
    (p.tokens != null ? '<span class="pt-tok" aria-label="' + esc(tokTxt(p.tokens)) + '">' + tokIco() + '<b id="hubPts">' + p.tokens + "</b></span>" : "") + "</div>";
}
function portadaDatoValor(k, v) {
  if (v == null || v === "") return "—";
  if (k === "plato" || k === "favorito") return esc(String(v));
  return esc(new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 }).format(Number(v) || 0));
}
function portadaDatosHtml(p) {
  // (sin elegir: mesas, estrellas y logros; si quitó los 3, ninguno)
  var c = p.c || {}, ks = (Array.isArray(c.datos) ? c.datos : ["mesas", "estrellas", "logros"]).filter(function (k) { return PT_DATOS[k]; }).slice(0, 3);
  if (!ks.length) return "";
  return '<div class="pt-datos">' + ks.map(function (k) {
    var v = p.datos[k], txt = k === "dias" && Number(v) === 1 ? "día aquí" : k === "racha" && Number(v) === 1 ? "día de racha" : PT_DATOS[k][1];
    return '<span class="pt-dato' + (k === "plato" || k === "favorito" ? " txt" : "") + '"><b>' + portadaDatoValor(k, v) + "</b><small>" + esc(txt) + "</small></span>";
  }).join("") + "</div>";
}
function portadaMedalla(x) {
  var k = String(x.k || ""), r = x.rareza && LOGRO_RAREZA_OK(x.rareza) ? x.rareza : (k.indexOf("pin_") === 0 ? "legendario" : "comun");
  var dib = k.indexOf("log_") === 0 ? (typeof LOGRO_COPA !== "undefined" ? LOGRO_COPA : "") : (CN_INS[cnInsKey(k)] ? cnSvg(CN_INS[cnInsKey(k)], "0 0 24 24") : "");
  return '<span class="pt-med r-' + r + '" title="' + esc(x.nombre || "") + '" aria-label="' + esc(x.nombre || "Logro") + '">' + dib + "</span>";
}
function LOGRO_RAREZA_OK(r) { return r === "comun" || r === "poco" || r === "raro" || r === "legendario"; }
function portadaVitrinaHtml(p, conNombres) {
  var v = (p.vitrina || []).slice(0, 3); if (!v.length) return "";
  return '<div class="pt-vitrina" aria-label="' + (p.propia ? "Tu vitrina" : "Su vitrina") + '">' + v.map(function (x) {
    return conNombres ? '<span class="pt-med-caja">' + portadaMedalla(x) + "<small>" + esc(x.nombre || "") + "</small></span>" : portadaMedalla(x);
  }).join("") + "</div>";
}
function portadaStickerHtml(k, cls) {
  return PT_STICKER[k] ? '<span class="pt-sticker' + (cls ? " " + cls : "") + '">' + cnSvg(PT_STICKER[k], "0 0 48 48") + "</span>" : "";
}
function portadaSocialHtml(p) {
  var rg = (p.regalos || []).slice(0, 6);
  var lista = rg.map(function (r) { return portadaStickerHtml(r.sticker); }).join("");
  var txt = (p.propia ? "Tienes " : "Tiene ") + shibuS(p.corazones, "corazón", "corazones") + (rg.length ? " y regalos" : "");
  var cuerpo = '<span class="pt-corazones">' + ptCorazonLleno() + "<b>" + p.corazones + "</b></span>" +
    (rg.length ? '<span class="pt-regalos">' + lista + "</span>" : '<span class="pt-sin-regalos">' + (p.propia ? "Tus regalos salen aquí" : "Sin regalos todavía") + "</span>");
  // (la suya: tocarla muestra quién le mandó cada regalo)
  return p.propia && p.c && !p.visita ? '<button type="button" class="pt-social" data-pt-regalos aria-label="' + esc(txt + ": ver quién te los mandó") + '">' + cuerpo +
      '<span class="pt-ver-regalos">' + ptIc("regalo") + "<span>Ver</span></span></button>"
    : '<div class="pt-social" aria-label="' + esc(txt) + '">' + cuerpo + "</div>";
}
function portadaFondoClase(c) {
  var f = c && c.fondo && PT_FONDO[c.fondo] ? c.fondo : "";
  return (c && c.dorado ? " pt-fondo-oro" : f ? " pt-fondo-" + f : " pt-fondo-liso");
}
// op.modo: «lado» (la suya, arriba de Mi perfil) o «grande» (en una ventana)
function portadaHtml(p, op) {
  op = op || {};
  var c = p.c || {}, tema = c.tema && CN_TEMA[c.tema] && c.tema !== "clasico" ? c.tema : "clasico";
  var editar = op.editar ? '<button type="button" class="pt-editar" data-carnet-abrir>' + cnIc("lapiz") + "<span>Personalizar</span></button>" : "";
  return '<section class="pt-portada pt-' + (op.modo || "lado") + " pt-tema-" + tema + (c.dorado ? " pt-dorado" : "") + (p.propia ? " propia" : "") + '"' +
      (op.modo === "lado" ? ' tabindex="0"' : "") + ' aria-label="' + esc(p.propia ? "Tu portada" : "Portada de " + p.nombre) + '">' +
    '<div class="pt-banner' + portadaFondoClase(c) + '">' + (c.dorado ? '<i class="pt-brillo" aria-hidden="true"></i>' : "") + editar + "</div>" +
    '<div class="pt-cuerpo">' +
      '<div class="pt-ava">' + portadaAvatar(p) + portadaMascotaHtml(p, op.salta) + "</div>" +
      '<div class="pt-id"><div class="pt-nomfila">' + portadaNombreHtml(p) + portadaEstadoHtml(p) + "</div>" + portadaNivelHtml(p) + "</div>" +
      (p.frase ? '<p class="pt-globo"><span>' + esc(p.frase) + "</span></p>" : "") +
      '<div class="pt-fila">' + portadaDatosHtml(p) + portadaVitrinaHtml(p, op.modo === "grande") + "</div>" +
      portadaSocialHtml(p) +
    "</div></section>";
}
// La suya arriba de Mi perfil (pos-carnet.js la pide en vez del carnet chico): su mascota salta si cumplió una misión
function portadaPropiaHtml() {
  var p = portadaMia(), salta = portadaDebeSaltar(p);
  var d = $("perfilDlg"); if (d) d.classList.add("con-portada");
  return portadaHtml(p, { modo: "lado", editar: true, salta: salta });
}
// La mascota salta cuando cumple una misión: al celebrarla (carnetFiestaHtml) y la próxima vez que se ve su portada (el
// salto dura unos 2 segundos)
var PT_SALTO_MS = 2100;
function portadaDebeSaltar(p) {
  var e = (typeof SHIBU !== "undefined" && SHIBU.est) || {}, hechas = (e.misiones || []).filter(function (x) { return x.hecha; }).length;
  var clave = (e.fecha || "") + "|" + hechas, nueva = false;
  if (PORTADA.hechas != null && PORTADA.hechas !== clave && hechas > Number(String(PORTADA.hechas).split("|")[1] || 0) && String(PORTADA.hechas).split("|")[0] === (e.fecha || "")) nueva = true;
  PORTADA.hechas = clave;
  if (PORTADA.saltar) { nueva = true; PORTADA.saltar = false; }
  if (nueva && p.c && p.c.mascota) PORTADA.saltaIni = Date.now();
  return !!(PORTADA.saltaIni && Date.now() - PORTADA.saltaIni < PT_SALTO_MS) && !!(p.c && p.c.mascota) && !(typeof shibuQuieto === "function" && shibuQuieto());
}
// La mascota en la celebración de una misión (la llama carnetFiestaHtml)
function portadaFiestaMascota(quieto) {
  var c = typeof carnetMio === "function" ? carnetMio() : null;
  if (!portadaHay() || !c || !c.mascota || !PT_MASCOTA[c.mascota]) return "";
  PORTADA.saltar = true;
  return '<span class="pt-fiesta-mascota' + (quieto ? "" : " salta") + '">' + cnSvg(PT_MASCOTA[c.mascota], "0 0 48 48") + "</span>";
}

// ---------------------------------------------------------------- La ventana (la portada de una compañera, una compra, sus regalos)
function portadaDlg() {
  var d = $("portadaDlg");
  if (!d) {
    document.body.insertAdjacentHTML("beforeend", '<dialog id="portadaDlg" class="pt-dlg" aria-label="Portada"><button type="button" class="xcerrar pt-dlg-cerrar" data-pt-cerrar>Cerrar</button>' +
      '<div class="pt-dlg-cuerpo" id="portadaDlgBody"></div></dialog>');
    d = $("portadaDlg");
    d.addEventListener("close", function () { PORTADA.modo = ""; PORTADA.viendo = null; PORTADA.compra = null; PORTADA.regaloSel = null; PORTADA.eligiendo = false; });
  }
  return d;
}
function portadaDlgAbre(modo) {
  var d = portadaDlg(); PORTADA.modo = modo; d.dataset.modo = modo;
  portadaDlgPinta();
  if (!d.open) d.showModal();
  var b = $("portadaDlgBody"); if (b) b.scrollTop = 0;
}
function portadaDlgPinta() {
  var b = $("portadaDlgBody"); if (!b) return;
  var d = $("portadaDlg"); d.dataset.modo = PORTADA.modo;
  b.innerHTML = PORTADA.modo === "visita" ? portadaVisitaHtml() : PORTADA.modo === "mia" ? portadaMiaGrandeHtml() : PORTADA.modo === "compra" ? portadaCompraHtml()
    : PORTADA.modo === "regalos" ? portadaRegalosHtml() : "";
}
// La suya en grande (en la caja acostada, al tocar la portada chica de la barra): con todo y «Personalizar»
var PT_MQ_CHICA = "(min-width: 761px) and (max-width: 1100px), (min-width: 761px) and (max-height: 700px)";
function portadaMiaGrandeHtml() {
  return portadaHtml(portadaMia(), { modo: "grande" }) +
    '<div class="pt-acciones"><button type="button" class="primary" data-carnet-abrir>' + cnIc("lapiz") + "Personalizar</button>" +
    '<button type="button" data-pt-regalos>' + ptIc("regalo") + "Mis regalos</button></div>";
}
// La portada de una compañera: al tocar su nombre en el Top maid
function portadaVer(id) {
  id = Number(id); if (!portadaHay() || !id) return;
  PORTADA.viendo = id; PORTADA.regaloSel = null; PORTADA.eligiendo = false;
  var v = PORTADA.visitas[id];
  if (!v || !v.d || Date.now() - v.at > PT_VISITA_MS) portadaVisitaPide(id);
  portadaDlgAbre("visita");
}
function portadaVisitaPide(id) {
  var quien = U.id, v = PORTADA.visitas[id] = PORTADA.visitas[id] || {};
  if (v.pide) return;
  v.err = ""; v.pide = true;
  rpc("pos_portada", { p_de: id }).then(function (d) {
    if (!U || U.id !== quien) return;
    v.d = d; v.at = Date.now();
  }, function (err) { if (U && U.id === quien) v.err = errMsg(err) || "Sin conexión"; }).then(function () {
    v.pide = false;
    if (PORTADA.modo === "visita" && PORTADA.viendo === id) portadaDlgPinta();
  });
}
function portadaVisitaHtml() {
  var id = PORTADA.viendo, v = PORTADA.visitas[id] || {};
  if (!v.d) {
    if (v.err) return '<div class="pt-dlg-vacio"><b>No se pudo cargar su portada.</b><span>' + esc(v.err) + '</span><button type="button" data-pt-reintentar>Reintentar</button></div>';
    return '<div class="hub-cargando pt-dlg-cargando" role="status" aria-label="Cargando su portada"><i></i><i></i><i></i></div>';
  }
  var d = v.d, p = portadaDeVisita(d), vi = d.visita || {}, nom = esc(String(p.nombre).split(" ")[0]);
  var h = portadaHtml(p, { modo: "grande" });
  if (vi.propia) return h + '<p class="pt-dlg-nota">Así ven tu portada tus compañeras.</p>';
  var quedan = Math.max(0, (Number(vi.tope) || 3) - (Number(vi.regalos_hoy) || 0)), precio = Number(vi.precio) || 0, saldo = Number(vi.saldo) || 0;
  if (PORTADA.eligiendo) {
    var sel = PORTADA.regaloSel;
    return h + '<div class="pt-regalar" role="group" aria-label="Elige un sticker para regalar">' +
      '<p class="pt-regalar-tit"><b>Elige un sticker para ' + nom + "</b><small>" + tokTxt(precio) + " cada uno · te quedan " + shibuS(quedan, "regalo", "regalos") + " hoy · tienes " + tokTxt(saldo) + "</small></p>" +
      '<div class="pt-stickers">' + Object.keys(PT_STICKER).map(function (k) {
        return '<button type="button" class="pt-st-opc' + (sel === k ? " on" : "") + '" data-pt-sticker="' + k + '" aria-pressed="' + (sel === k) + '">' + portadaStickerHtml(k) + "<small>" + esc(PT_STICKER_TXT[k]) + "</small></button>";
      }).join("") + "</div>" +
      '<div class="pt-acciones"><button type="button" data-pt-regalar-no>Volver</button>' +
      '<button type="button" class="primary" data-pt-regalar-si' + (sel && !PORTADA.ocupado ? "" : " disabled") + ">" + ptIc("regalo") +
        (sel ? "Regalar " + esc(PT_STICKER_TXT[sel].toLowerCase()) + " por " + tokTxt(precio) : "Elige un sticker") + "</button></div></div>";
  }
  var sinTok = saldo < precio, sinHoy = quedan <= 0;
  return h + '<div class="pt-acciones pt-visita-acc">' +
    '<button type="button" class="pt-dar-corazon' + (vi.corazon_hoy ? " dado" : "") + '" data-pt-corazon' + (vi.corazon_hoy || PORTADA.ocupado ? " disabled" : "") + ">" +
      (vi.corazon_hoy ? ptCorazonLleno() + "Hoy ya le diste tu corazón" : ptIc("corazon") + "Dejarle un corazón") + "</button>" +
    '<button type="button" class="pt-dar-regalo" data-pt-regalar' + (sinHoy || sinTok || PORTADA.ocupado ? " disabled" : "") + ">" + ptIc("regalo") +
      (sinHoy ? "Hoy ya diste tus " + (Number(vi.tope) || 3) + " regalos" : "Regalarle un sticker · " + tokTxt(precio)) + "</button></div>" +
    '<p class="pt-dlg-nota">' + (sinHoy ? "Mañana puedes regalar otra vez." : sinTok ? "Tienes " + tokTxt(saldo) + ": un regalo cuesta " + tokTxt(precio) + "." :
      "Un corazón al día por compañera (gratis). Los regalos son de adorno: hasta " + (Number(vi.tope) || 3) + " al día.") + "</p>";
}
// Sus regalos (la suya): quién le mandó cada uno
function portadaRegalosHtml() {
  var p = portadaMia(), rg = p.regalos || [];
  return '<div class="pt-mis-regalos"><h2>Tus regalos</h2><p class="pt-corazones-txt">' + ptCorazonLleno() + "<b>" + shibuS(p.corazones, "corazón", "corazones") + "</b> de tus compañeras</p>" +
    (rg.length ? '<ul class="pt-lista-regalos">' + rg.map(function (r) {
      return "<li>" + portadaStickerHtml(r.sticker) + "<span><b>" + esc(PT_STICKER_TXT[r.sticker] || "Sticker") + "</b><small>de " + esc(r.de || "una compañera") +
        (r.at ? " · " + portadaFecha(r.at) : "") + "</small></span></li>";
    }).join("") + "</ul>" : '<p class="pt-dlg-nota">Todavía no te regalan nada. Tus compañeras te dejan corazones y stickers desde el Top maid.</p>') +
    '<p class="pt-dlg-nota">Salen tus últimos 6. Son de adorno: no se venden ni se cambian.</p>' +
    '<div class="pt-acciones">' + (PORTADA.desde === "mia" ? '<button type="button" data-pt-volver>Volver</button>' : "") + '<button type="button" data-pt-cerrar>Cerrar</button></div></div>';
}
function portadaFecha(at) { var d = new Date(at); return isNaN(d) ? "" : d.getDate() + " " + PT_MESES[d.getMonth()]; }

// ---------------------------------------------------------------- Corazones y regalos
function portadaCorazon() {
  var id = PORTADA.viendo, v = PORTADA.visitas[id]; if (!v || !v.d || PORTADA.ocupado) return;
  var quien = U.id, nom = String(v.d.corto || v.d.nombre || "").split(" ")[0];
  PORTADA.ocupado = true; portadaDlgPinta();
  rpc("pos_portada_corazon", { p_para: id }).then(function (r) {
    if (!U || U.id !== quien) return;
    v.d.portada = Object.assign({}, v.d.portada || {}, { corazones: r.corazones });
    v.d.visita = Object.assign({}, v.d.visita || {}, { corazon_hoy: true });
    toast("Le dejaste tu corazón a " + nom);
  }, function (err) {
    if (/ya le diste/i.test(errMsg(err))) { v.d.visita = Object.assign({}, v.d.visita || {}, { corazon_hoy: true }); }
    toast(errMsg(err) || "No se pudo dejar el corazón");
  }).then(function () {
    PORTADA.ocupado = false;
    if (PORTADA.modo === "visita" && PORTADA.viendo === id) {
      portadaDlgPinta();
      var c = document.querySelector("#portadaDlgBody .pt-corazones"); if (c && !(typeof shibuQuieto === "function" && shibuQuieto())) c.classList.add("late");
    }
  });
}
function portadaRegalar() {
  var id = PORTADA.viendo, v = PORTADA.visitas[id], k = PORTADA.regaloSel; if (!v || !v.d || !k || PORTADA.ocupado) return;
  var quien = U.id, nom = String(v.d.corto || v.d.nombre || "").split(" ")[0], precio = Number((v.d.visita || {}).precio) || 0;
  PORTADA.ocupado = true; portadaDlgPinta();
  rpc("pos_portada_regalo", { p_para: id, p_sticker: k }).then(function (r) {
    if (!U || U.id !== quien) return;
    v.d.portada = Object.assign({}, v.d.portada || {}, { regalos: r.regalos || (v.d.portada || {}).regalos });
    v.d.visita = Object.assign({}, v.d.visita || {}, { regalos_hoy: r.regalos_hoy, saldo: r.saldo, tope: r.tope });
    portadaTokens(r.saldo);
    PORTADA.eligiendo = false; PORTADA.regaloSel = null;
    toast("Le regalaste " + (PT_STICKER_UN[k] || "un sticker") + " a " + nom + " (" + tokTxt(precio) + ")");
  }, function (err) { notice(errMsg(err) || "No se pudo regalar", "err"); }).then(function () {
    PORTADA.ocupado = false;
    if (PORTADA.modo === "visita" && PORTADA.viendo === id) portadaDlgPinta();
  });
}
// Sus tokens cambiaron: el chip de arriba, la portada y «Personalizar» se ponen al día
function portadaTokens(saldo) {
  if (saldo == null) return;
  if (typeof SHIBU !== "undefined" && SHIBU.est) { SHIBU.est.puntos = saldo; SHIBU.chipPts = saldo; if (typeof shibuChip === "function") shibuChip(); }
  if (CARNET.det) CARNET.det.saldo = saldo;
  if ($("perfilDlg") && $("perfilDlg").open && typeof shibuHubLado === "function") { HUB.firmaLado = ""; shibuHubLado(); }
}

// ---------------------------------------------------------------- «Personalizar»: el editor de la portada (lo pide carnetPanel)
function portadaPieza(tipo, clave) {
  var l = (CARNET.det && CARNET.det.catalogo) || [];
  for (var i = 0; i < l.length; i++) if (l[i].tipo === tipo && l[i].clave === clave) return l[i];
  return null;
}
function portadaTemporada() { var l = (CARNET.det && CARNET.det.temporadas) || []; return l[0] || null; }
// «Navidad es gratis hasta el 6 de enero.» (la ayuda de las secciones con piezas de temporada)
function portadaTemporadaTxt() {
  var t = portadaTemporada(); if (!t) return "";
  var d = new Date(String(t.hasta) + "T12:00:00");
  return " " + esc(t.nombre) + " es gratis hasta el " + (isNaN(d) ? "" : d.getDate() + " de " + (SHIBU_MESES[d.getMonth()] || "")) + ".";
}
// Lo que dice el botón de una pieza: su precio, su candado, «Tuya», «Gratis hasta…»
function portadaEtiqueta(pz) {
  if (!pz) return "";
  if (pz.temporada && pz.como !== "gratis" && pz.como !== "nivel" && !pz.comprada) {
    return '<em class="pt-chip tem">Gratis</em>';
  }
  if (pz.como === "tokens") return pz.comprada ? '<em class="pt-chip tuya">' + cnIc("ok") + "Tuya</em>" : '<em class="pt-chip precio">' + tokIco() + (Number(pz.precio) || 0) + "</em>";
  if (pz.como === "nivel" && pz.falta) return '<em class="pt-chip candado">' + cnIc("candado") + "Nv " + pz.nivel + "</em>";
  if (pz.como === "temporada" && pz.falta) return '<em class="pt-chip candado">' + cnIc("candado") + esc(String(pz.falta).replace(/^Solo en /, "")) + "</em>";
  if (pz.como === "top") return '<em class="pt-chip top">' + (pz.falta ? cnIc("candado") : "") + "Top maid</em>";
  return "";
}
// Una opción de una pieza del catálogo (fondo, marco, efecto, accesorio o mascota)
function portadaOpcPieza(tipo, clave, dibujo, txt, puesta) {
  var pz = portadaPieza(tipo, clave);
  var estado = !pz ? "" : pz.falta && pz.como === "tokens" ? " a-comprar" : pz.falta ? " cerrada" : "";
  return '<button type="button" class="pt-opc' + (puesta ? " on" : "") + estado + '" data-pt-k="' + tipo + '" data-pt-v="' + esc(clave) + '" aria-pressed="' + !!puesta + '"' +
    ' aria-label="' + esc(txt + (pz && pz.falta ? ": " + pz.falta : "")) + '">' + dibujo + "<small>" + esc(txt) + "</small>" + portadaEtiqueta(pz) + "</button>";
}
function portadaOpcSimple(k, v, dibujo, txt, puesta, cerrado) {
  return '<button type="button" class="pt-opc' + (puesta ? " on" : "") + (cerrado ? " cerrada" : "") + '" data-pt-k="' + k + '" data-pt-v="' + esc(v) + '" aria-pressed="' + !!puesta + '">' +
    dibujo + "<small>" + esc(txt) + "</small>" + (cerrado ? '<em class="pt-chip candado">' + cnIc("candado") + "Nv " + carnetPideNivel(k) + "</em>" : "") + "</button>";
}
function portadaSec(titulo, cuerpo, ayuda, cand) {
  return '<section class="pt-sec"><h3>' + titulo + (cand || "") + "</h3>" + (ayuda ? '<p class="cn-ayuda">' + ayuda + "</p>" : "") + cuerpo + "</section>";
}
function portadaFirma() { return [CARNET.ver, PORTADA.sub, !!CARNET.det, CARNET.detErr, CARNET.guardando, (CARNET.det || {}).saldo, PORTADA.ocupado].join("|"); }
function portadaEditor() {
  var cab = typeof shibuHubCab === "function" ? shibuHubCab("Personaliza tu portada", "Lo gratis se pone al tocarlo; lo que tiene candado se abre al subir de nivel y lo que tiene precio se compra con tus tokens.") : "";
  var d = CARNET.det;
  if (!d) {
    if (CARNET.detErr) return cab + '<div class="hub-vacio"><b>No se pudo cargar tu portada.</b><span>' + esc(CARNET.detErr) + '</span><button type="button" id="cnReintentar">Reintentar</button></div>';
    return cab + '<div class="hub-cargando" role="status" aria-label="Cargando tu portada"><i></i><i></i><i></i></div>';
  }
  if (!PT_SUBS.some(function (s) { return s[0] === PORTADA.sub; })) PORTADA.sub = "portada";
  return cab + '<div class="pt-editor"><div class="pt-ed-cab"><div class="cn-subs pt-subs" role="tablist">' + PT_SUBS.map(function (s) {
      return '<button type="button" role="tab" class="cn-sub' + (PORTADA.sub === s[0] ? " on" : "") + '" aria-selected="' + (PORTADA.sub === s[0]) + '" data-pt-sub="' + s[0] + '">' + s[1] + "</button>";
    }).join("") + "</div>" +
    '<span class="pt-saldo">' + tokIco() + "Tienes <b>" + (Number(d.saldo) || 0) + "</b></span></div>" +
    '<div class="pt-grupo">' + portadaEdSub(PORTADA.sub) + "</div>" + carnetNivelTxt() + "</div>";
}
function portadaEdSub(sub) {
  var c = carnetMio() || {}, d = CARNET.det || {}, nombre = String((SHIBU.est && SHIBU.est.nombre) || (U && U.name) || ""), ini = esc(nombre.charAt(0).toUpperCase() || "?");
  var nivel = carnetNivel();
  if (sub === "portada") {
    var fondoPuesto = c.fondo_elegido !== undefined ? c.fondo_elegido : c.fondo;
    var fondos = Object.keys(PT_FONDO).filter(function (k) { var pz = portadaPieza("fondo", k); return pz && (k !== "navidad" || pz.temporada || !pz.falta); });
    var marcoPuesto = c.marco || "";
    return portadaSec("Fondo de la portada", '<div class="pt-opcs fondos">' +
        portadaOpcSimple("fondo", "", '<span class="pt-mues pt-fondo-liso pt-tema-' + (c.tema || "clasico") + '"></span>', "Liso", !fondoPuesto) +
        fondos.map(function (k) { return portadaOpcPieza("fondo", k, '<span class="pt-mues pt-fondo-' + k + '"></span>', PT_FONDO[k], fondoPuesto === k); }).join("") + "</div>",
        "Puntos, rayas y cuadros son gratis; estrellas, sakura y olas se abren en el nivel 3; los especiales se compran." + portadaTemporadaTxt()) +
      portadaSec("Marco del avatar", '<div class="pt-opcs">' +
        portadaOpcSimple("marco", "", '<span class="pt-marco pt-mini pt-m-' + PT_MARCO_NIVEL[Math.min(5, nivel)] + '"><span class="pt-cara pt-ini">' + ini + "</span></span>", "El de mi nivel", !marcoPuesto) +
        Object.keys(PT_MARCO).map(function (k) { return portadaOpcPieza("marco", k, '<span class="pt-marco pt-mini pt-m-' + k + '"><span class="pt-cara pt-ini">' + ini + "</span></span>", PT_MARCO[k], marcoPuesto === k); }).join("") + "</div>",
        "Cada nivel trae su marco; puedes usar cualquiera de los que ya abriste.") +
      portadaSec("Colores de tu portada", '<div class="pt-opcs">' + Object.keys(CN_TEMA).map(function (k) {
        return portadaOpcSimple("tema", k === "clasico" ? "" : k, '<span class="pt-mues pt-tema-mues pt-tema-' + k + '"><i></i></span>', CN_TEMA[k], (c.tema || "clasico") === k, !carnetAbierto("tema"));
      }).join("") + "</div>", "", carnetCandado("tema"));
  }
  if (sub === "avatar") {
    var accPuesto = c.accesorio_elegido !== undefined ? c.accesorio_elegido : c.accesorio;
    var accs = Object.keys(PT_ACC).filter(function (k) { var pz = portadaPieza("accesorio", k); return pz && (k !== "gorro_navidad" || pz.temporada || !pz.falta) && (k !== "corona" || !pz.falta); });
    var ava = function (a, acc) {
      return '<span class="pt-marco pt-mini pt-m-base">' + (a && CN_AVA[a] ? '<span class="pt-cara">' + cnSvg(CN_AVA[a], "0 0 48 48") + "</span>" : '<span class="pt-cara pt-ini">' + ini + "</span>") +
        (acc ? '<svg class="pt-acc" viewBox="0 0 64 64" aria-hidden="true">' + PT_ACC[acc] + "</svg>" : "") + "</span>";
    };
    return portadaSec("Avatar", '<div class="pt-opcs">' + portadaOpcSimple("avatar", "", '<span class="pt-marco pt-mini pt-m-base"><span class="pt-cara pt-ini">' + ini + "</span></span>", "Tu inicial", !c.avatar, !carnetAbierto("avatar")) +
        Object.keys(CN_AVA).map(function (k) { return portadaOpcSimple("avatar", k, ava(k), CN_AVA_TXT[k], c.avatar === k, !carnetAbierto("avatar")); }).join("") + "</div>", "", carnetCandado("avatar")) +
      portadaSec("Accesorio", '<div class="pt-opcs">' + portadaOpcSimple("accesorio", "", ava(c.avatar), "Sin accesorio", !accPuesto) +
        accs.map(function (k) { return portadaOpcPieza("accesorio", k, ava(c.avatar, k), PT_ACC_TXT[k], accPuesto === k); }).join("") + "</div>",
        "Se compran una vez y son tuyos. " + (portadaPieza("accesorio", "corona") && !portadaPieza("accesorio", "corona").falta ? "La corona es tuya por ser la Top maid del mes." :
          "La corona sale solo para la Top maid del mes.") + portadaTemporadaTxt()) +
      portadaSec("Avatar y fondo dorados", '<div class="pt-opcs">' + portadaOpcSimple("dorado", c.dorado ? "no" : "si", '<span class="pt-mues pt-fondo-oro"></span>',
        c.dorado ? "Puestos (tócalo para quitarlos)" : "Ponerlos", !!c.dorado, !carnetAbierto("dorado")) + "</div>", "", carnetCandado("dorado"));
  }
  if (sub === "nombre") {
    return portadaSec("Color de tu nombre", '<div class="pt-opcs">' + Object.keys(CN_COLOR).map(function (k) {
        return portadaOpcSimple("color", k, '<span class="pt-nom-mues" style="color:' + CN_COLOR[k][1] + '">' + esc(nombre.split(" ")[0] || "Mei") + "</span>", CN_COLOR[k][0], (c.color || "rosa") === k);
      }).join("") + "</div>", "Si no tienes avatar, tu inicial también va en este color.") +
      portadaSec("Efecto del nombre", '<div class="pt-opcs">' + portadaOpcSimple("efecto", "", '<span class="pt-nom-mues" style="color:' + portadaColor(c) + '">' + esc(nombre.split(" ")[0] || "Mei") + "</span>", "Sin efecto", !c.efecto) +
        Object.keys(PT_EFECTO).map(function (k) {
          return portadaOpcPieza("efecto", k, '<span class="pt-nom-mues pt-nombre pt-ef-' + k + '" style="--pt-col:' + portadaColor(c) + '" data-txt="' + esc(nombre.split(" ")[0] || "Mei") + '">' + esc(nombre.split(" ")[0] || "Mei") + "</span>", PT_EFECTO[k], c.efecto === k);
        }).join("") + "</div>", "Contorno en el nivel 3, arcoíris en el 4 y dorado en el 5.");
  }
  if (sub === "sobre") {
    var mx = Number(d.frase_max) || 40, dias = "", meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    var est = c.estado_elegido !== undefined ? c.estado_elegido : c.estado;
    for (var i = 1; i <= 31; i++) dias += '<option value="' + i + '"' + (Number(c.cumple_dia) === i ? " selected" : "") + ">" + i + "</option>";
    return portadaSec("Tu frase", '<div class="cn-frase-caja"><input type="text" id="cnFrase" data-max="' + mx + '" autocomplete="off" spellcheck="true" value="' + esc(c.frase || "") +
        '" placeholder="Por ejemplo: ¡Hoy vengo con todo!"><span class="cn-cuenta" id="cnFraseN">' + String(c.frase || "").length + "/" + mx + "</span>" +
        '<button type="button" class="primary" id="cnFraseOk">Guardar</button>' + (c.frase ? '<button type="button" id="cnFraseQuitar">Quitar</button>' : "") + "</div>",
        "Sale en un globo en tu portada. Hasta " + mx + " letras, sin enlaces ni teléfonos.") +
      portadaSec("Tu estado de hoy", '<div class="pt-estados">' + PT_ESTADOS.map(function (k) {
        return '<button type="button" class="pt-estado-opc' + (est === k ? " on" : "") + '" data-pt-k="estado" data-pt-v="' + k + '" aria-pressed="' + (est === k) + '" style="--c:' + PT_ESTADO[k][1] + '"><i></i>' + esc(PT_ESTADO[k][0]) + "</button>";
      }).join("") + "</div>", "Vale por hoy: mañana eliges otro. En tu cumpleaños sale «De cumple» solo.") +
      portadaSec("Plato favorito", '<div class="cn-plato-caja">' + (c.plato_id ? '<span class="cn-plato-foto">' + shibuFoto({ dish_id: c.plato_id }) + "</span>" : "") +
        '<select id="cnPlato"><option value="">Sin plato favorito</option>' + carnetPlatosOpc(c.plato_id) + "</select></div>", "Lo puedes mostrar como uno de tus 3 datos.") +
      portadaSec("Tu cumpleaños", '<div class="cn-cumple-caja"><select id="cnDia"><option value="">Día</option>' + dias + "</select>" +
        '<select id="cnMes"><option value="">Mes</option>' + meses.map(function (m, k) {
          return '<option value="' + (k + 1) + '"' + (Number(c.cumple_mes) === k + 1 ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select>" +
        '<button type="button" class="primary" id="cnCumpleOk">Guardar</button>' + (c.cumple_dia ? '<button type="button" id="cnCumpleQuitar">Quitar</button>' : "") + "</div>",
        "Solo el día y el mes, si quieres. Ese día Shibu te saluda y tu estado dice «De cumple».");
  }
  if (sub === "datos") {
    var ds = Array.isArray(c.datos) ? c.datos : ["mesas", "estrellas", "logros"];
    var tienes = (d.logros || []).concat((d.pines || []).map(function (p) { return { k: "pin_" + p, nombre: CN_PIN_TXT[p] || "Pin", rareza: "legendario" }; }));
    var vit = c.vitrina || [], abV = carnetAbierto("vitrina"), abC = carnetAbierto("celebracion");
    return portadaSec("Tus 3 datos", '<div class="pt-estados">' + PT_DATOS_ORDEN.map(function (k) {
        var on = ds.indexOf(k) >= 0;
        return '<button type="button" class="pt-dato-opc' + (on ? " on" : "") + '" data-pt-dato="' + k + '" aria-pressed="' + on + '">' + (on ? cnIc("ok") : "") + esc(PT_DATOS[k][0]) + "</button>";
      }).join("") + "</div>", "Elige 3 para mostrar en tu portada. Tus compañeras los ven cuando la visitan.") +
      portadaSec("Vitrina de logros", tienes.length ? '<div class="pt-opcs vitrina">' + tienes.map(function (x) {
          var on = vit.indexOf(x.k) >= 0;
          return '<button type="button" class="pt-opc pt-opc-med' + (on ? " on" : "") + '" data-cn-vit="' + esc(x.k) + '"' + (abV ? "" : " disabled") + ' aria-pressed="' + on + '">' +
            portadaMedalla(x) + "<small>" + esc(x.nombre || "") + "</small></button>";
        }).join("") + "</div>" : '<p class="cn-vacio">Todavía no tienes logros: ganas el primero con tu primera comanda cobrada.</p>',
        "Elige hasta 3 de los logros que ganaste para lucirlos.", carnetCandado("vitrina")) +
      portadaSec("Tu celebración", '<div class="pt-opcs">' + Object.keys(CN_FIESTA).map(function (k) {
          return portadaOpcSimple("celebracion", k === "confeti" ? "" : k, '<span class="cn-mues cn-fiesta-' + k + '"></span>', CN_FIESTA[k], (c.celebracion || "confeti") === k, !abC);
        }).join("") + "</div>" + '<button type="button" id="cnFiestaVer"' + (abC ? "" : " disabled") + ">Verla</button>",
        "Lo que sale en tu tablet cuando cumples una misión.", carnetCandado("celebracion"));
  }
  // la mascota
  var mas = c.mascota || "";
  return portadaSec("Tu mascota", '<div class="pt-opcs mascotas">' + portadaOpcSimple("mascota", "", '<span class="pt-sin-mascota">' + ptIc("corazon") + "</span>", "Sin mascota", !mas) +
      Object.keys(PT_MASCOTA).map(function (k) { return portadaOpcPieza("mascota", k, '<span class="pt-mascota-mues">' + cnSvg(PT_MASCOTA[k], "0 0 48 48") + "</span>", PT_MASCOTA_TXT[k], mas === k); }).join("") + "</div>",
      "Te acompaña en tu portada y da un saltito cada vez que cumples una misión. Se compra una vez y es tuya.");
}

// ---------------------------------------------------------------- Comprar con tokens (con la confirmación y el precio)
function portadaCompraAbre(pz) {
  PORTADA.compra = { tipo: pz.tipo, clave: pz.clave, nombre: pz.nombre, precio: Number(pz.precio) || 0 };
  portadaDlgAbre("compra");
}
function portadaCompraDibujo(k) {
  var c = carnetMio() || {}, ini = esc(String((SHIBU.est && SHIBU.est.nombre) || (U && U.name) || "?").charAt(0).toUpperCase());
  if (k.tipo === "fondo") return '<span class="pt-mues grande pt-fondo-' + k.clave + '"></span>';
  if (k.tipo === "mascota") return '<span class="pt-mascota-mues grande">' + cnSvg(PT_MASCOTA[k.clave] || "", "0 0 48 48") + "</span>";
  if (k.tipo === "accesorio") return '<span class="pt-marco grande pt-m-base">' + (c.avatar && CN_AVA[c.avatar] ? '<span class="pt-cara">' + cnSvg(CN_AVA[c.avatar], "0 0 48 48") + "</span>" : '<span class="pt-cara pt-ini">' + ini + "</span>") +
    '<svg class="pt-acc" viewBox="0 0 64 64" aria-hidden="true">' + (PT_ACC[k.clave] || "") + "</svg></span>";
  return "";
}
function portadaCompraHtml() {
  var k = PORTADA.compra; if (!k) return "";
  var saldo = Number((CARNET.det || {}).saldo) || 0, falta = k.precio - saldo;
  return '<div class="pt-compra"><div class="pt-compra-dib">' + portadaCompraDibujo(k) + "</div>" +
    "<h2>Comprar «" + esc(k.nombre) + "»</h2>" +
    '<p class="pt-compra-precio">' + tokIco() + "<b>" + tokTxt(k.precio) + "</b></p>" +
    '<p class="pt-compra-txt">' + (falta > 0 ? "Tienes " + tokTxt(saldo) + ": te faltan " + tokTxt(falta) + "." : "Tienes " + tokTxt(saldo) + ": te quedan " + tokTxt(saldo - k.precio) + ".") +
      " Es tuyo para siempre y se pone en tu portada.</p>" +
    '<div class="pt-acciones"><button type="button" data-pt-cerrar>Cancelar</button>' +
      '<button type="button" class="primary" data-pt-comprar' + (falta > 0 || PORTADA.ocupado ? " disabled" : "") + ">" + (PORTADA.ocupado ? "Comprando…" : "Comprar por " + tokTxt(k.precio)) + "</button></div></div>";
}
function portadaComprar() {
  var k = PORTADA.compra; if (!k || PORTADA.ocupado || !U) return;
  var quien = U.id;
  PORTADA.ocupado = true; portadaDlgPinta();
  rpc("pos_portada_comprar", { p_pieza: k.tipo + ":" + k.clave, p_precio: k.precio }).then(function (r) {
    if (!U || U.id !== quien) return;
    if (r.carnet) { CARNET.yo = Object.assign({}, CARNET.yo || {}, r.carnet); CARNET.todas[quien] = Object.assign({}, CARNET.todas[quien] || {}, r.carnet); }
    var pz = portadaPieza(k.tipo, k.clave); if (pz) { pz.comprada = true; pz.falta = null; }
    CARNET.ver++;
    portadaTokens(r.saldo);
    var d = $("portadaDlg"); if (d && d.open) d.close();
    toast(r.ya ? "Ya lo tenías: no se cobró otra vez" : "¡Listo! «" + k.nombre + "» ya es tuyo y está en tu portada");
    if (typeof shibuPronto === "function") shibuPronto();
  }, function (err) { notice(errMsg(err) || "No se pudo comprar", "err"); }).then(function () {
    PORTADA.ocupado = false;
    if (PORTADA.modo === "compra") portadaDlgPinta();
    if (typeof carnetPinta === "function") carnetPinta();
  });
}

// ---------------------------------------------------------------- Toques
document.addEventListener("click", function (ev) {
  var t = ev.target; if (!t.closest) return;
  var b;
  // En el Top maid: el nombre de una compañera abre su portada
  if ((b = t.closest("[data-pt-ver]")) && t.closest("#perfilBody")) { portadaVer(b.dataset.ptVer); return; }
  // Su portada: sus regalos (quién se los mandó)
  if (t.closest("#perfilLado [data-pt-regalos]")) { PORTADA.desde = ""; portadaDlgAbre("regalos"); return; }
  // En la barra angosta (caja acostada), tocar la portada chica la abre en grande
  if (t.closest("#perfilLado .pt-lado") && !t.closest("button") && window.matchMedia && window.matchMedia(PT_MQ_CHICA).matches) { portadaDlgAbre("mia"); return; }
  if (t.closest("#portadaDlg")) {
    if (t.closest("[data-pt-cerrar]")) { $("portadaDlg").close(); return; }
    if (t.closest("[data-carnet-abrir]")) { $("portadaDlg").close(); if (typeof carnetAbre === "function") carnetAbre(); return; }
    if (t.closest("[data-pt-regalos]")) { PORTADA.desde = PORTADA.modo; portadaDlgAbre("regalos"); return; }
    if (t.closest("[data-pt-volver]")) { portadaDlgAbre(PORTADA.desde || "mia"); return; }
    if (t.closest("[data-pt-reintentar]")) { portadaVisitaPide(PORTADA.viendo); portadaDlgPinta(); return; }
    if ((b = t.closest("[data-pt-corazon]")) && !b.disabled) { portadaCorazon(); return; }
    if ((b = t.closest("[data-pt-regalar]")) && !b.disabled) { PORTADA.eligiendo = true; PORTADA.regaloSel = null; portadaDlgPinta(); return; }
    if (t.closest("[data-pt-regalar-no]")) { PORTADA.eligiendo = false; PORTADA.regaloSel = null; portadaDlgPinta(); return; }
    if ((b = t.closest("[data-pt-sticker]"))) { PORTADA.regaloSel = b.dataset.ptSticker; portadaDlgPinta(); return; }
    if ((b = t.closest("[data-pt-regalar-si]")) && !b.disabled) { portadaRegalar(); return; }
    if ((b = t.closest("[data-pt-comprar]")) && !b.disabled) { portadaComprar(); return; }
    return;
  }
  if (!t.closest("#perfilBody") || !portadaHay()) return;
  if ((b = t.closest("[data-pt-sub]"))) { PORTADA.sub = b.dataset.ptSub; shibuHubPanel(false); var g = document.querySelector("#perfilBody .pt-grupo"); if (g) g.scrollTop = 0; return; }
  if ((b = t.closest("[data-pt-dato]"))) {
    var c0 = carnetMio() || {}, ds = (Array.isArray(c0.datos) ? c0.datos : ["mesas", "estrellas", "logros"]).slice(), k0 = b.dataset.ptDato, i0 = ds.indexOf(k0);
    if (i0 >= 0) ds.splice(i0, 1);
    else { if (ds.length >= 3) { toast("Son 3 datos: quita uno primero"); return; } ds.push(k0); }
    carnetGuarda({ datos: ds });
    return;
  }
  if ((b = t.closest("[data-pt-k]"))) {
    var k = b.dataset.ptK, v = b.dataset.ptV || "", c = carnetMio() || {};
    if (["fondo", "marco", "efecto", "accesorio", "mascota"].indexOf(k) >= 0 && v) {
      var pz = portadaPieza(k, v);
      if (pz && pz.falta) {
        if (pz.como === "tokens") { portadaCompraAbre(pz); return; }
        var n = Number(pz.nivel) || 0, dd = CARNET.det || {}, niv = dd.niveles || [25, 150, 450, 1000, 2000];
        toast(pz.como === "nivel" ? pz.falta + ": te faltan " + Math.max(1, (niv[n - 1] || 0) - (Number(dd.xp) || 0)) + " XP" : pz.falta);
        return;
      }
    } else if (b.classList.contains("cerrada")) {
      toast("Se abre en el nivel " + carnetPideNivel(k) + " (" + (CN_NIVELES[carnetPideNivel(k) - 1] || "") + ")");
      return;
    }
    if (k === "dorado") { carnetGuarda({ dorado: v === "si" }); return; }
    if (k === "estado") { var actual = c.estado_elegido !== undefined ? c.estado_elegido : c.estado; carnetGuarda({ estado: actual === v ? null : v }, actual === v ? "Estado quitado" : ""); return; }
    var antes = k === "fondo" ? (c.fondo_elegido !== undefined ? c.fondo_elegido : c.fondo) : k === "accesorio" ? (c.accesorio_elegido !== undefined ? c.accesorio_elegido : c.accesorio)
      : k === "color" ? c.color || "rosa" : k === "tema" ? c.tema || "" : c[k];
    if ((antes || "") === v) return;
    var o = {}; o[k] = v || null; carnetGuarda(o);
  }
});
document.addEventListener("keydown", function (ev) {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.matches && ev.target.matches("#perfilBody [data-pt-ver]")) { ev.preventDefault(); portadaVer(ev.target.dataset.ptVer); }
  if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.matches && ev.target.matches("#perfilLado .pt-lado")) { ev.preventDefault(); portadaDlgAbre("mia"); }
});
// Al cerrar la celebración de una misión con Mi perfil abierto: la mascota salta en su portada
document.addEventListener("DOMContentLoaded", function () {
  var s = $("shibuDlg");
  if (s) s.addEventListener("close", function () {
    if (PORTADA.saltar && $("perfilDlg") && $("perfilDlg").open && portadaHay() && typeof shibuHubLado === "function") { HUB.firmaLado = ""; shibuHubLado(); }
  });
});

// ---------------------------------------------------------------- El Top maid (pos-shibu.js): cada nombre abre su portada
// El atributo para la fila de una maid: su id (de mis_ranking; con una base de antes, el de su carnet)
function portadaVerAttr(x) {
  if (!portadaHay() || !x) return "";
  var id = Number(x.id) || 0;
  if (!id && typeof carnetPorCorto === "function") { var c = carnetPorCorto(x.nombre); id = c ? Number(c.id) || 0 : 0; }
  return id ? ' data-pt-ver="' + id + '" role="button" tabindex="0" aria-label="' + esc("Ver la portada de " + (x.nombre || "")) + '"' : "";
}
function portadaPista() {
  return portadaHay() ? '<p class="olimpo-nota pt-pista">' + ptIc("ojo") + "Toca un nombre para ver su portada, dejarle un corazón o un regalo.</p>" : "";
}
