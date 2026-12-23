// Dibuja el paquete para diseñar a una rival a la medida de la mesa, en un LIENZO DE PANTALLA COMPLETA (1920 × 1080 px).
// Todo sale de la cámara y de las medidas del propio juego, así que lo que se dibuje encima cae en su sitio:
//   plantilla-pantalla-completa.jpg (+ @2x)   la pantalla entera con la mesa en perspectiva (cuadrícula cada 10 cm), las reglas
//                                            de altura, las zonas ocupadas por letreros y dados y dónde puede apoyar las manos
//   mesa-limpia.jpg                           la mesa real del juego, sin rival ni letreros (para dibujar encima o dársela a una IA)
//   maniqui-<postura>.jpg                     un maniquí de medidas en esa postura, con lo que mide cada parte en píxeles
//   capas/maniqui-<postura>-detras.png        las dos capas de esa postura, transparentes: lo que va DETRÁS de la mesa
//   capas/maniqui-<postura>-encima.png        … y lo que va ENCIMA de la mesa (por delante de su borde)
//   en-el-juego-<postura>.jpg                 el maniquí puesto en el juego, en un teléfono (en reposo y las posturas que tocan la mesa)
//   medidas.json                              todos los números
// Además deja en web/arte/ las capas del maniquí y la cuadrícula, para verlas en el juego con ?pose=apoyada o ?plantilla=1.
// uso: node hacer-plantillas.js <url de la versión web> <carpeta de salida>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const CM = 55;                     // centímetros por cada unidad del juego: con esta escala la rival mide lo que una persona
const W = 1920, H = 1080;          // el lienzo: toda la pantalla, en 16:9
const TINTA = '#1B2D6B', ROSA = '#EA5BA6', CELESTE = '#2FB2E8', ORO = '#FFC928', VERDE = '#2FA866';

(async () => {
  const [base, dir] = process.argv.slice(2);
  const arte = path.resolve(__dirname, '../web/arte'), capas = path.join(dir, 'capas'), listaJs = path.resolve(__dirname, '../web/js/maniqui.js');
  fs.mkdirSync(capas, { recursive: true });
  if (!fs.existsSync(listaJs)) fs.writeFileSync(listaJs, 'export const MANIQUI = {};\n');       // el juego la importa: sin ella no abre
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const abrir = async (vp, escala, consulta) => {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: escala })).newPage();
    page.on('pageerror', e => console.log('ERROR en la página:', e.message));
    await page.goto(`${base}?calidad=0&limpio=1&${consulta}`);
    await page.waitForFunction(() => window.__juego && window.__juego.st.fase === 'elige', null, { timeout: 60000 });
    await page.waitForTimeout(1300);
    return page;
  };

  // ------------------------------------------------------------------ 1. la cámara y las medidas, leídas del juego
  const juego = await abrir({ width: W, height: H }, 1, 'caras=5.5.2.c.e-2.3.4.c.s&lag=2#arcade');
  const m = await juego.evaluate(async () => {
    const { MESA } = await import('./js/escena.js');
    const j = window.__juego.mundo, cam = j.camara, T = j.T, d = new T.Vector3();
    cam.getWorldDirection(d);
    const caja = sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(n => +n.toFixed(1)); };
    const g = document.getElementById('globo');
    g.hidden = false; g.textContent = 'Tus dados ya muestran lo que valen. Toca los que quieras lanzar y luego «Lanzar». Gana la suma más alta: quien pierde baja 1 de vida.';
    return {
      MESA, vista: [...cam.matrixWorldInverse.elements], proy: [...cam.projectionMatrix.elements],
      camara: { x: cam.position.x, y: cam.position.y, z: cam.position.z, fov: cam.fov, picado: Math.asin(-d.y) * 180 / Math.PI },
      borde: j.aPantalla(0, 0.035, MESA.borde).y,
      cajas: { placaRival: caja('#placaRival'), notas: caja('.notas'), globo: caja('#globo'), placaYo: caja('#placaYo'), botones: caja('.accion') },
    };
  });
  const focal = (H / 2) / Math.tan(m.camara.fov * Math.PI / 360);
  const mul = (e, [x, y, z, w]) => [e[0] * x + e[4] * y + e[8] * z + e[12] * w, e[1] * x + e[5] * y + e[9] * z + e[13] * w, e[2] * x + e[6] * y + e[10] * z + e[14] * w, e[3] * x + e[7] * y + e[11] * z + e[15] * w];
  // De centímetros de la mesa a píxeles del lienzo. X: a la derecha del centro. Y: hacia arriba desde la tabla.
  // Z: hacia el jugador desde el borde lejano (negativo = detrás del borde, donde está ella). k = píxeles por centímetro allí.
  const P = (X, Y, Z) => {
    const v = mul(m.vista, [X / CM, Y / CM, m.MESA.borde + Z / CM, 1]), c = mul(m.proy, v);
    return { x: (c[0] / c[3] * 0.5 + 0.5) * W, y: (-c[1] / c[3] * 0.5 + 0.5) * H, k: focal / -v[2] / CM, fondo: -v[2] * CM };
  };
  const r1 = n => Math.round(n * 10) / 10, r0 = n => Math.round(n);
  const zCm = z => (z - m.MESA.borde) * CM;                       // de la «z» del juego a centímetros desde el borde lejano
  const camCm = { X: 0, Y: m.camara.y * CM, Z: zCm(m.camara.z) }; // dónde está el ojo del jugador
  const fondoPantalla = (() => { let a = 0, b = 200; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (P(0, 0, c).y < H) a = c; else b = c; } return a; })();
  const horizonte = H / 2 - focal * Math.tan(m.camara.picado * Math.PI / 180);

  // lo que ocupa cada cosa de la mesa, en centímetros
  const mr = m.MESA.manoRival, tp = m.MESA.tapete;
  const Z = {
    bandejaRival: { x: (mr.paso * 4 + 0.2) / 2 * CM, z0: zCm(mr.z - 0.075), z1: zCm(mr.z + 0.075) },
    tapete: { x: tp.x * CM, z0: zCm(tp.z0), z1: zCm(tp.z1) }, fila: zCm(m.MESA.fila),
    bandejaMia: { x: 1.59 / 2 * CM, z0: zCm(m.MESA.filaMano - 0.15), z1: zCm(m.MESA.filaMano + 0.15) },
    dado: 0.22 * CM, mini: 0.22 * mr.escala * CM,
  };
  // dónde puede apoyar las manos sin tapar dados: entre el borde y la franja de los dados, a los lados de su bandeja
  const APOYO = { x0: Z.bandejaRival.x + 3, x1: 86, z0: 0.5, z1: 15 };

  // ------------------------------------------------------------------ 2. utilidades para dibujar
  const fuente = 'file://' + path.resolve(__dirname, '../web/fuentes') + '/';
  const estilo = `<style>@font-face{font-family:Poppins;font-weight:600;src:url(${fuente}poppins-600.woff2)}@font-face{font-family:Poppins;font-weight:800;src:url(${fuente}poppins-800.woff2)}@font-face{font-family:Poppins;font-weight:900;src:url(${fuente}poppins-900.woff2)}html,body{margin:0;background:transparent}svg{display:block}</style>`;
  const svg = (cuerpo, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Poppins, Arial, sans-serif"><defs>${defs}</defs>${cuerpo}</svg>`;
  async function pintar(contenido, archivo, { escala = 1, fondo = false, jpg = 0 } = {}) {
    const hoja = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: escala })).newPage();
    await hoja.setContent(estilo + contenido);
    await hoja.evaluate(() => document.fonts.ready); await hoja.waitForTimeout(350);
    await hoja.screenshot({ path: archivo, omitBackground: !fondo, ...(jpg ? { type: 'jpeg', quality: jpg } : {}) });
    await hoja.close();
  }
  const T = (x, y, t, o = {}) => `<text x="${r1(x)}" y="${r1(y)}" font-size="${o.s || 20}" font-weight="${o.w || 800}" fill="${o.c || TINTA}" text-anchor="${o.a || 'start'}"${o.h === 0 ? '' : ` stroke="${o.hc || '#fff'}" stroke-width="${o.h || 5}" paint-order="stroke" stroke-linejoin="round"`}${o.r ? ` transform="rotate(${o.r} ${r1(x)} ${r1(y)})"` : ''}>${t}</text>`;
  const L = (a, b, o = {}) => `<line x1="${r1(a.x)}" y1="${r1(a.y)}" x2="${r1(b.x)}" y2="${r1(b.y)}" stroke="${o.c || TINTA}" stroke-width="${o.w || 2}"${o.d ? ` stroke-dasharray="${o.d}"` : ''}${o.o ? ` opacity="${o.o}"` : ''} stroke-linecap="round"/>`;
  const poli = (pts, o = {}) => `<polygon points="${pts.map(p => `${r1(p.x)},${r1(p.y)}`).join(' ')}" fill="${o.f || 'none'}"${o.fo ? ` fill-opacity="${o.fo}"` : ''} stroke="${o.c || 'none'}" stroke-width="${o.w || 0}"${o.d ? ` stroke-dasharray="${o.d}"` : ''} stroke-linejoin="round"/>`;
  const enMesa = (x0, x1, z0, z1) => [P(x0, 0, z0), P(x1, 0, z0), P(x1, 0, z1), P(x0, 0, z1)];       // un rectángulo acostado en la mesa
  const caja = ([x, y, w, h], o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 14}" fill="${o.f || 'none'}"${o.fo ? ` fill-opacity="${o.fo}"` : ''} stroke="${o.c || 'none'}" stroke-width="${o.w || 0}"${o.d ? ` stroke-dasharray="${o.d}"` : ''}/>`;

  // ------------------------------------------------------------------ 3. la mesa en perspectiva: cuadrícula cada 10 cm
  const mitad = z => (W / 2) / P(0, 0, z).k + 6;                 // cuántos centímetros de mesa se ven hacia cada lado a esa distancia
  function cuadricula({ color = '#ffffff', fuerte = 0.75, suave = 0.38, textos = true, halo = TINTA } = {}) {
    let s = '';
    for (let x = -120; x <= 120; x += 10) {                      // líneas que vienen hacia el jugador
      const a = P(x, 0, 0), b = P(x, 0, fondoPantalla + 4);
      if (Math.min(a.x, b.x) > W + 40 || Math.max(a.x, b.x) < -40) continue;
      s += L(a, b, { c: color, w: x === 0 ? 3 : x % 50 === 0 ? 2.2 : 1.3, o: x % 50 === 0 ? fuerte : suave });
    }
    for (let z = 10; z < fondoPantalla; z += 10) {               // líneas paralelas al borde
      const ancho = mitad(z);
      s += L(P(-ancho, 0, z), P(ancho, 0, z), { c: color, w: 2.2, o: fuerte });
      if (textos) s += T(P(4, 0, z).x, P(0, 0, z).y - 7, `${z} cm`, { s: 18, c: '#fff', hc: halo, h: 5, w: 800 });
    }
    if (textos) for (const x of [-80, -60, -40, -20, 20, 40, 60, 80]) { const p = P(x, 0, 0.2); s += T(p.x, p.y + 21, `${x > 0 ? '+' : '−'}${Math.abs(x)}`, { s: 16, c: '#fff', hc: halo, h: 5, a: 'middle', w: 800 }); }
    return s;
  }
  const lineaMesa = (o = {}) => `<line x1="0" y1="${r1(m.borde)}" x2="${W}" y2="${r1(m.borde)}" stroke="${ROSA}" stroke-width="${o.w || 6}"/>`;
  const zonasMesa = (o = {}) => {                                // lo que ocupa el juego sobre la mesa y dónde se pueden apoyar las manos
    const a = APOYO, etiqueta = o.textos !== false;
    let s = '';
    for (const lado of [-1, 1]) {
      const q = enMesa(lado * a.x0, lado * a.x1, a.z0, a.z1);
      s += poli(q, { f: VERDE, fo: 0.3, c: '#7BE3A4', w: 3, d: '12 7' });
      if (etiqueta) { const p = P(lado * (a.x0 + a.x1) / 2, 0, (a.z0 + a.z1) / 2); s += T(p.x, p.y + 7, 'aquí puede apoyar las manos', { s: 19, a: 'middle', c: '#fff', hc: '#14613a', h: 6 }); }
    }
    s += poli(enMesa(-Z.bandejaRival.x, Z.bandejaRival.x, Z.bandejaRival.z0, Z.bandejaRival.z1), { c: ORO, w: 3.5, d: '10 7', f: ORO, fo: 0.12 });
    s += poli(enMesa(-Z.tapete.x, Z.tapete.x, Z.tapete.z0, Z.tapete.z1), { c: ORO, w: 3.5, d: '10 7', f: ORO, fo: 0.08 });
    s += poli(enMesa(-Z.bandejaMia.x, Z.bandejaMia.x, Z.bandejaMia.z0, Z.bandejaMia.z1 + 6), { c: ORO, w: 3.5, d: '10 7', f: ORO, fo: 0.08 });
    if (etiqueta) {
      const t = (x, z, txt, dy = 0) => { const p = P(x, 0, z); return T(p.x, p.y + dy, txt, { s: 19, a: 'middle', c: '#fff', hc: '#7a5a00', h: 6 }); };
      s += t(0, Z.bandejaRival.z1, 'sus 5 dados (los dibuja el juego)', 24);
      s += t(-52, Z.fila, 'aquí caen los dados del jugador', 6) + t(52, Z.fila, 'aquí caen los dados de ella', 6);
      s += t(0, (Z.bandejaMia.z0 + Z.bandejaMia.z1) / 2, 'la mano del jugador', 8);
    }
    return s;
  };
  // la cuadrícula sola, transparente: se pone en el juego sobre la mesa para comprobar que coincide (?plantilla=1)
  await pintar(svg(cuadricula({ color: '#ffffff', fuerte: 0.8, suave: 0.4 }) + zonasMesa() + lineaMesa()), path.join(arte, 'plantilla-lineas.png'));

  // ------------------------------------------------------------------ 4. la mesa real, sin rival ni letreros
  await juego.addStyleTag({ content: '#capaRival, #capaRivalEncima, #ui { visibility: hidden !important; }' });
  await juego.waitForTimeout(300);
  await juego.screenshot({ path: path.join(dir, 'mesa-limpia.jpg'), type: 'jpeg', quality: 90 });
  const mesaLimpia = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, 'mesa-limpia.jpg')).toString('base64');
  await juego.close();

  // ------------------------------------------------------------------ 5. el maniquí de medidas
  // Medidas de una chica de 1,55 m, en centímetros. La mesa le llega a la cintura: de la tabla a la coronilla hay unos 61 cm.
  const v3 = { mas: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], menos: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], por: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    largo: a => Math.hypot(a[0], a[1], a[2]), uno: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    punto: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    entre: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
  const BRAZO = 23.5, ANTEBRAZO = 20.5, PALMA = 8, DEDOS = 7.5, CABEZA = 9.4;
  // El codo, sabiendo dónde están el hombro y la muñeca y hacia dónde se abre (así el brazo mide siempre lo mismo).
  function codo(hombro, muneca, hacia) {
    const d = v3.menos(muneca, hombro), l = Math.min(v3.largo(d), BRAZO + ANTEBRAZO - 0.05);
    const u = v3.uno(d), a = (BRAZO * BRAZO - ANTEBRAZO * ANTEBRAZO + l * l) / (2 * l), h = Math.sqrt(Math.max(0, BRAZO * BRAZO - a * a));
    const lado = v3.uno(v3.menos(hacia, v3.por(u, v3.punto(hacia, u))));
    return v3.mas(v3.mas(hombro, v3.por(u, a)), v3.por(lado, h));
  }
  // Cada postura: dónde están la cadera, el pecho, el cuello, la cabeza y los hombros, y qué hace cada brazo.
  // Un brazo: la muñeca, hacia dónde apunta la mano y hacia dónde se abre el codo (o dónde está el codo, con «codoEn»).
  // La mano: abierta (normal), «senala» (índice estirado), «abre» (dedos separados, soltando o tomando dados) o «puno».
  // «mira»: a qué punto mira (si falta, mira a la cámara, que es el jugador). «marcas»: otros puntos con rótulo.
  const DE_PIE = { cadera: [0, -10, -10.5], pecho: [0, 21.5, -10], cuello: [0, 36.5, -9], cabeza: [0, 51.1, -7.5], hombros: [[-14, 33, -9.5], [14, 33, -9.5]] };
  const QUIETA_I = { muneca: [-6.5, 12.5, -5], mano: [0.86, -0.45, 0.1], codo: [-1, -0.1, -0.5] }, QUIETA_D = { muneca: [6.5, 12.5, -5], mano: [-0.86, -0.45, 0.1], codo: [1, -0.1, -0.5] };
  const POSTURAS = {
    reposo: {
      titulo: 'En reposo', nota: 'De pie detrás de la mesa, con las manos juntas por delante. No toca la mesa: todo va en la capa «detrás».', dice: 'Tu turno. Sin presión…',
      ...DE_PIE, brazos: [QUIETA_I, QUIETA_D],
    },
    apoyada: {
      titulo: 'Molesta: apoyada en la mesa, señalando al jugador', corto: 'Apoyada y señalando', nota: 'Se inclina sobre la mesa, carga el peso en una mano y con la otra señala a la cámara.', dice: '¡Eh, tú! ¿Otra vez un par?',
      cadera: [1, -10, -12], pecho: [2.5, 20.5, -3], cuello: [3.5, 34, 3.5], cabeza: [4, 46.5, 10.5], hombros: [[-11, 32.5, 1], [17, 30.5, -2.5]],
      brazos: [{ muneca: [-13, 51, 40], mano: 'jugador', codo: [-1, -0.8, 0], senala: true }, { muneca: [41, 3, 5], mano: [0.8, -0.08, 0.6], codo: [1, 0.3, -0.6] }],
    },
    lanza: {
      titulo: 'Lanza sus dados', nota: 'Estira un brazo sobre la mesa y suelta los dados hacia su lado de la línea. Dura menos de un segundo.', dice: '¡Combo!',
      cadera: [0, -10, -11], pecho: [1, 21.5, -8], cuello: [1.5, 36, -5.5], cabeza: [2, 50, -3], hombros: [[-13, 33, -8], [15, 32.5, -6]],
      brazos: [{ ...QUIETA_I, muneca: [-7, 12.5, -5] }, { muneca: [24, 15, 17], mano: [0.3, -0.42, 0.86], codo: [1, 0.35, -0.1], abre: true, rotulo: 'mano que lanza' }],
    },
    golpea: {
      titulo: 'Golpea la mesa', nota: 'Molesta por perder un choque: se inclina y da con las dos manos sobre la mesa, a los lados de sus dados.', dice: '¡Eso no cuenta!',
      cadera: [0, -10, -12], pecho: [0, 20.5, -4], cuello: [0, 34, 2], cabeza: [0, 46, 8.5], hombros: [[-15, 31.5, -1], [15, 31.5, -1]],
      brazos: [{ muneca: [-33, 3, 0.5], mano: [-0.35, -0.08, 0.93], codo: [-1, 0.4, -0.5] }, { muneca: [33, 3, 0.5], mano: [0.35, -0.08, 0.93], codo: [1, 0.4, -0.5] }],
    },
    rendida: {
      titulo: 'Se deja caer en la mesa', nota: 'Derrotada: se hunde tras la mesa, abre los brazos sobre ella y apoya la barbilla en el borde. Así no tapa sus dados.', dice: 'GG… bien jugado.',
      cadera: [0, -34, -17], pecho: [0, -9, -13], cuello: [0, 2.5, -9.5], cabeza: [0, 12.5, -6.5], hombros: [[-14, -3, -11.5], [14, -3, -11.5]],
      brazos: [{ codoEn: [-28, 2.5, 2], muneca: [-47, 2.6, 8], mano: [-0.94, -0.04, 0.33] }, { codoEn: [28, 2.5, 2], muneca: [47, 2.6, 8], mano: [0.94, -0.04, 0.33] }],
    },
    codos: {
      titulo: 'Codos en la mesa', nota: 'Esperando o aburrida: apoya los codos a los lados de sus dados y sostiene la cara con las manos.', dice: '¿Lanzas hoy o mañana?',
      cadera: [0, -22, -33], pecho: [0, 3, -14], cuello: [0, 12, -3.5], cabeza: [0, 24, 5], hombros: [[-13.5, 8, -12], [13.5, 8, -12]],
      brazos: [{ codoEn: [-31, 3, 6], muneca: [-16.5, 18.5, 6.5], mano: [0.6, 0.78, -0.1], rotulo: 'mano en la mejilla' }, { codoEn: [31, 3, 6], muneca: [16.5, 18.5, 6.5], mano: [-0.6, 0.78, -0.1], rotulo: 'mano en la mejilla' }],
      marcas: [{ en: [31, 0, 6], texto: 'codo apoyado' }],
    },
    recoge: {
      titulo: 'Recoge uno de sus dados', nota: 'Baja una mano hasta su bandeja y toma un dado, mirándolo. Tapa ese dado menos de un segundo.', dice: 'A ver este…',
      cadera: [0, -10, -11], pecho: [1, 21, -7], cuello: [1.5, 35, -3], cabeza: [2, 48.5, 0.5], hombros: [[-13, 32.5, -7], [15, 32, -5]],
      brazos: [{ ...QUIETA_I, muneca: [-7, 12.5, -5] }, { muneca: [13, 14.5, 1], mano: [-0.28, -0.72, 0.63], codo: [1, 0.2, -0.4], abre: true, rotulo: 'mano que recoge' }],
      mira: [9, 3.5, 8],
    },
    celebra: {
      titulo: 'Celebra', nota: 'Gana un choque o la partida: levanta los dos puños a los lados de la cabeza. No toca la mesa.', dice: '¡GG!',
      cadera: [0, -10, -10.5], pecho: [0, 22, -10.5], cuello: [0, 37, -10], cabeza: [0, 51.5, -9], hombros: [[-14, 34, -10], [14, 34, -10]],
      brazos: [{ muneca: [-25, 47, -7], mano: [-0.1, 0.99, 0.1], codo: [-1, -0.7, 0.2], puno: true }, { muneca: [25, 47, -7], mano: [0.1, 0.99, 0.1], codo: [1, -0.7, 0.2], puno: true }],
    },
    cruzada: {
      titulo: 'Brazos cruzados', nota: 'Impaciente o retadora: cruza los brazos por delante, sin tocar la mesa.', dice: 'Te estoy esperando.',
      ...DE_PIE, cabeza: [1, 51, -7.5],
      brazos: [{ codoEn: [-19.5, 15.5, -5], muneca: [1, 18, -2.5], mano: [0.98, 0.12, -0.06] }, { codoEn: [19.5, 15.5, -5], muneca: [-1, 21.5, -1], mano: [-0.98, 0.1, -0.06], rotulo: 'mano' }],
    },
    guardia: {
      titulo: 'En guardia', nota: 'Su escudo para un golpe: levanta un antebrazo frente al pecho, con el puño cerrado. No toca la mesa.', dice: '¡Escudo activado!',
      cadera: [0, -10, -11], pecho: [-0.5, 21.5, -11], cuello: [-1, 36.5, -10.5], cabeza: [-1.5, 51, -9.5], hombros: [[-14, 33, -10], [13.5, 33.5, -9]],
      brazos: [{ ...QUIETA_I, muneca: [-7, 12.5, -5] }, { codoEn: [17, 20, 3], muneca: [-3, 31.5, 3.5], mano: [-0.8, 0.55, 0.2], puno: true }],
    },
    pensando: {
      titulo: 'Pensando', nota: 'Ladea la cabeza y se lleva una mano a la barbilla; con la otra se sostiene el codo. No toca la mesa.', dice: 'Calculando probabilidades…',
      ...DE_PIE, cuello: [0.5, 36.5, -9], cabeza: [2.5, 50.8, -7.5],
      brazos: [{ muneca: [13, 12.5, -3], mano: [0.95, 0.15, 0.06], codo: [-1, -0.3, -0.3] }, { codoEn: [20, 14, -4], muneca: [8, 31, -1.5], mano: [-0.45, 0.88, 0.05], rotulo: 'mano en la barbilla' }],
      mira: [-70, 150, 60],
    },
  };
  function piezas(p) {                       // la postura hecha esferas y «huesos» (cilindros que se afinan), por grupos
    const g = { tronco: [], cabeza: [], brazoI: [], brazoD: [], dedoI: [], dedoD: [] }, ojo = [camCm.X, camCm.Y, camCm.Z], junturas = [];
    const esfera = (grupo, c, r) => g[grupo].push({ a: c, b: c, ra: r, rb: r });
    const hueso = (grupo, a, b, ra, rb) => g[grupo].push({ a, b, ra, rb });
    esfera('tronco', p.cadera, 12.5); hueso('tronco', p.cadera, p.pecho, 10, 11.2); hueso('tronco', p.hombros[0], p.hombros[1], 4.3, 4.3);
    hueso('tronco', p.pecho, p.cuello, 8.2, 3); hueso('tronco', p.cuello, v3.entre(p.cuello, p.cabeza, 0.5), 2.9, 2.9);
    esfera('cabeza', p.cabeza, CABEZA);
    const datos = { manos: [] };
    p.brazos.forEach((b, i) => {
      const grupo = i ? 'brazoD' : 'brazoI', dedo = i ? 'dedoD' : 'dedoI', h = p.hombros[i], c = b.codoEn || codo(h, b.muneca, b.codo);
      // «jugador»: la mano apunta al pecho del jugador (un poco por debajo de la cámara, para que el dedo se vea)
      const dir = b.mano === 'jugador' ? v3.uno(v3.menos(v3.mas(ojo, [3, -24, 0]), b.muneca)) : v3.uno(b.mano), nudillos = v3.mas(b.muneca, v3.por(dir, PALMA));
      hueso(grupo, h, c, 3.5, 3); hueso(grupo, c, b.muneca, 2.9, 2.2);
      junturas.push({ c: h, r: 2.3 }, { c, r: 2 }, { c: b.muneca, r: 1.6 });
      if (b.senala) { hueso(grupo, b.muneca, nudillos, 2.6, 3.5); esfera(grupo, nudillos, 3.9); hueso(dedo, nudillos, v3.mas(nudillos, v3.por(dir, DEDOS + 1.5)), 1.3, 1.05); }
      else if (b.puno) { hueso(grupo, b.muneca, nudillos, 2.6, 3.5); esfera(grupo, nudillos, 3.9); }
      else if (b.abre) { hueso(grupo, b.muneca, nudillos, 2.6, 3.5); for (const t of [-1, 0, 1]) hueso(grupo, nudillos, v3.mas(nudillos, v3.por(v3.uno([dir[0] + t * 0.42, dir[1], dir[2]]), DEDOS)), 1.2, 0.9); }
      else { hueso(grupo, b.muneca, nudillos, 2.6, 3.5); hueso(grupo, nudillos, v3.mas(nudillos, v3.por(dir, DEDOS)), 3.3, 2.2); }
      datos.manos.push({ nudillos, punta: v3.mas(nudillos, v3.por(dir, DEDOS)), codo: c });
    });
    return { g, datos, junturas };
  }
  // Dibuja el maniquí en sus dos capas. Va «encima» todo lo que está por delante del borde de la mesa (Z ≥ 0).
  function maniqui(p, { tenue = false } = {}) {
    const { g, datos, junturas } = piezas(p), capa = { detras: '', encima: '' }, sombras = [];
    const trozos = {};                        // cada hueso, partido en trozos cortos, para que la perspectiva lo afine bien y se reparta entre capas
    for (const [grupo, lista] of Object.entries(g)) {
      if (!lista.length) continue;
      trozos[grupo] = [];
      for (const h of lista) {
        const n = Math.max(1, Math.ceil(v3.largo(v3.menos(h.b, h.a)) / 3));
        for (let i = 0; i < n; i++) {
          const a = v3.entre(h.a, h.b, i / n), b = v3.entre(h.a, h.b, (i + 1) / n), ra = h.ra + (h.rb - h.ra) * i / n, rb = h.ra + (h.rb - h.ra) * (i + 1) / n;
          trozos[grupo].push({ a, b, ra, rb, donde: (a[2] + b[2]) / 2 >= 0 ? 'encima' : 'detras' });
        }
      }
    }
    const forma = t => {
      const a = P(...t.a), b = P(...t.b), ra = t.ra * a.k, rb = t.rb * b.k, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
      let f = `<circle cx="${r1(a.x)}" cy="${r1(a.y)}" r="${r1(ra)}"/>`;
      if (l > 0.5) { const nx = -dy / l, ny = dx / l; f += `<circle cx="${r1(b.x)}" cy="${r1(b.y)}" r="${r1(rb)}"/><polygon points="${r1(a.x + nx * ra)},${r1(a.y + ny * ra)} ${r1(b.x + nx * rb)},${r1(b.y + ny * rb)} ${r1(b.x - nx * rb)},${r1(b.y - ny * rb)} ${r1(a.x - nx * ra)},${r1(a.y - ny * ra)}"/>`; }
      return f;
    };
    const lejos = grupo => trozos[grupo].reduce((t, x) => t + P(...x.a).fondo, 0) / trozos[grupo].length;
    const orden = Object.keys(trozos).sort((a, b) => lejos(b) - lejos(a));       // primero lo más lejano
    const color = { detras: tenue ? '#e6e9f1' : '#dfe3ee', encima: tenue ? '#d6eefa' : '#b7e2f7' }, borde = tenue ? '#9aa3c0' : TINTA, grosor = tenue ? 4 : 6;
    for (const donde of ['detras', 'encima']) for (const grupo of orden) {
      const formas = trozos[grupo].filter(t => t.donde === donde).map(forma).join('');
      if (!formas) continue;
      capa[donde] += `<g fill="${borde}" stroke="${borde}" stroke-width="${grosor}" stroke-linejoin="round">${formas}</g><g fill="${color[donde]}">${formas}</g>`;
      if (grupo.startsWith('brazo')) for (const j of junturas.filter(j => (j.c[2] >= 0 ? 'encima' : 'detras') === donde && g[grupo].some(h => h.a === j.c || h.b === j.c))) {
        const q = P(...j.c); capa[donde] += `<circle cx="${r1(q.x)}" cy="${r1(q.y)}" r="${r1(j.r * q.k)}" fill="#fff" fill-opacity=".85" stroke="${borde}" stroke-width="${tenue ? 2 : 3}"/>`;
      }
      if (grupo === 'cabeza') {               // la cruz de la cara: hacia dónde mira (a la cámara, o a «mira»). Solo se dibuja la parte que da a la cámara
        const c = p.cabeza, ojo = [camCm.X, camCm.Y, camCm.Z], F = v3.uno(v3.menos(p.mira || ojo, c)), R = v3.uno(v3.cruz([0, 1, 0], F)), U = v3.cruz(F, R), aCam = v3.uno(v3.menos(ojo, c));
        const linea = f => {
          const tramos = []; let actual = [];
          for (let i = 0; i <= 36; i++) {
            const pt = f(-1.5 + i * 3 / 36), visible = v3.punto(v3.menos(pt, c), aCam) > CABEZA * 0.06;
            if (visible) { const q = P(...pt); actual.push(`${r1(q.x)},${r1(q.y)}`); } else if (actual.length) { tramos.push(actual); actual = []; }
          }
          if (actual.length) tramos.push(actual);
          return tramos.filter(t => t.length > 1).map(t => `<polyline points="${t.join(' ')}"/>`).join('');
        };
        const ojos = linea(t => v3.mas(v3.mas(c, v3.por(R, Math.sin(t) * CABEZA)), v3.mas(v3.por(F, Math.cos(t) * CABEZA), v3.por(U, -0.08 * CABEZA))));
        const nariz = linea(t => v3.mas(c, v3.mas(v3.por(U, Math.sin(t) * CABEZA), v3.por(F, Math.cos(t) * CABEZA))));
        capa[donde] += `<g fill="none" stroke="${borde}" stroke-width="${tenue ? 2.5 : 3}" opacity=".6" stroke-linecap="round">${ojos}${nariz}</g>`;
      }
    }
    // la sombra de lo que toca la mesa (o casi): eso es lo que «pega» una mano a la mesa
    for (const lista of Object.values(trozos)) for (const t of lista) if (t.donde === 'encima' && t.a[1] - t.ra < 6) {
      const c = P(t.a[0] + 1.5, 0, t.a[2] + 1), rx = t.ra * c.k * 1.25, ry = rx * 0.62, fuerza = Math.max(0, 1 - (t.a[1] - t.ra) / 6);
      sombras.push(`<ellipse cx="${r1(c.x)}" cy="${r1(c.y)}" rx="${r1(rx)}" ry="${r1(ry)}" opacity="${r1(fuerza)}"/>`);
    }
    if (sombras.length) capa.encima = `<g fill="#0b1233" opacity=".4" filter="url(#difusa)">${sombras.join('')}</g>` + capa.encima;
    return { ...capa, datos };
  }
  const DIFUSA = '<filter id="difusa" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>';

  const fichas = {}, solo = (process.env.SOLO || '').split(',').filter(Boolean);       // SOLO=golpea,codos → solo esas hojas (para ajustar una postura)
  const quitar = f => { try { fs.unlinkSync(f); } catch (e) {} };
  for (const [id, p] of Object.entries(POSTURAS)) {
    if (solo.length && !solo.includes(id)) continue;
    const mq = maniqui(p), hayEncima = mq.encima.length > 0;
    await pintar(svg(mq.detras, DIFUSA), path.join(capas, `maniqui-${id}-detras.png`));
    fs.copyFileSync(path.join(capas, `maniqui-${id}-detras.png`), path.join(arte, `maniqui-${id}-detras.png`));
    if (hayEncima) { await pintar(svg(mq.encima, DIFUSA), path.join(capas, `maniqui-${id}-encima.png`)); fs.copyFileSync(path.join(capas, `maniqui-${id}-encima.png`), path.join(arte, `maniqui-${id}-encima.png`)); }
    else for (const d of [capas, arte]) quitar(path.join(d, `maniqui-${id}-encima.png`));       // si no toca la mesa, no hay capa «encima»
    // lo que mide cada parte en esta postura, en píxeles del lienzo
    const cab = P(...p.cabeza), coronilla = P(p.cabeza[0], p.cabeza[1] + CABEZA, p.cabeza[2]), radio = CABEZA * cab.k;
    const ficha = { titulo: p.titulo, cuando: p.nota, capas: hayEncima ? ['detras', 'encima'] : ['detras'],
      cabeza: { x: r0(cab.x), y: r0(cab.y), ancho: r0(2 * radio), coronillaY: r0(coronilla.y), pxPorCm: r1(cab.k), capa: p.cabeza[2] >= 0 ? 'encima' : 'detras' },
      hombros: r0(P(...p.hombros[1]).x - P(...p.hombros[0]).x + 10 * P(...p.hombros[0]).k), manos: [], marcas: [],
      etiqueta: [+Math.min(0.9, (cab.x + radio * 0.95) / W).toFixed(3), +Math.max(0.01, (cab.y - radio * 1.08) / H).toFixed(3)] };
    let notas = '';
    const rotulo = (q, lineas, lado, dy = 0) => { const x = q.x + lado * 30, a = lado > 0 ? 'start' : 'end'; return L({ x: q.x + lado * 4, y: q.y }, { x: x - lado * 6, y: q.y + dy - 7 }, { c: '#fff', w: 3 }) + lineas.map((t, i) => T(x, q.y + dy + i * 26, t, { s: i ? 20 : 22, a, c: '#fff', hc: TINTA, h: 7, w: i ? 800 : 900 })).join(''); };
    const manos = mq.datos.manos.map((mano, i) => ({ ...mano, i, b: p.brazos[i], n: P(...mano.nudillos) }));
    const juntas = Math.hypot(manos[0].n.x - manos[1].n.x, manos[0].n.y - manos[1].n.y) < 190;
    for (const { n, i, b, nudillos } of manos) {
      const ancho = r0(7.8 * n.k);
      ficha.manos.push({ x: r0(n.x), y: r0(n.y), anchoPalma: ancho, pxPorCm: r1(n.k), haciaElJugador_cm: r1(nudillos[2]), sobreLaMesa_cm: r1(nudillos[1]), capa: nudillos[2] >= 0 ? 'encima' : 'detras' });
      if (juntas && i === 0) continue;                                 // dos manos juntas: un solo rótulo
      const queHace = b.rotulo || (b.senala ? 'mano que señala' : b.puno ? 'puño' : nudillos[1] < 5 ? 'mano apoyada' : juntas ? 'manos juntas' : 'mano');
      const donde = nudillos[2] < 0 ? `${r0(-nudillos[2])} cm detrás del borde y ${r0(nudillos[1])} cm de alto` : nudillos[1] < 5 ? `sobre la mesa, a ${r0(nudillos[2])} cm del borde` : `a ${r0(nudillos[2])} cm del borde y ${r0(nudillos[1])} cm de alto`;
      // el rótulo va hacia fuera de la cabeza (y arriba, si la mano está a su altura); cerca del borde del lienzo, hacia dentro
      const lado = juntas ? -1 : n.x < 520 ? 1 : n.x > W - 520 ? -1 : n.x < cab.x ? -1 : 1, arriba = n.y < cab.y + radio * 0.6;
      notas += rotulo({ x: n.x + lado * 4.4 * n.k, y: n.y }, [`${queHace}: ${ancho} px de ancho`, donde, `aquí 1 cm = ${r1(n.k)} px`], lado, b.senala ? -78 : arriba ? -66 : juntas ? 62 : 50);
    }
    for (const marca of p.marcas || []) {
      const q = P(...marca.en); ficha.marcas.push({ que: marca.texto, x: r0(q.x), y: r0(q.y), haciaElJugador_cm: marca.en[2] });
      notas += rotulo({ x: q.x + 16, y: q.y + 6 }, [`${marca.texto}: en (${r0(q.x)}, ${r0(q.y)})`, `sobre la mesa, a ${r0(marca.en[2])} cm del borde`], 1, 58);
    }
    const ocupada = manos.some(({ n }) => n.x > cab.x && n.x < cab.x + radio + 420 && n.y < cab.y - radio * 0.2);       // ¿hay una mano donde iría el rótulo de la cabeza?
    notas += ocupada ? rotulo({ x: cab.x, y: cab.y + radio * 0.98 }, [`cabeza: ${ficha.cabeza.ancho} px de ancho`, `aquí 1 cm = ${r1(cab.k)} px`], 1, 74)
      : rotulo({ x: cab.x + radio * 0.74, y: cab.y - radio * 0.7 }, [`cabeza: ${ficha.cabeza.ancho} px de ancho`, `aquí 1 cm = ${r1(cab.k)} px`], 1, -40);
    fichas[id] = ficha;
    const leyenda = `<g transform="translate(36 ${H - 196})"><rect width="1130" height="160" rx="22" fill="${TINTA}" fill-opacity=".93" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
      ${T(26, 46, `MANIQUÍ DE MEDIDAS · ${p.titulo}`, { s: 26, w: 900, c: '#fff', h: 0 })}${T(26, 80, p.nota, { s: 18, w: 600, c: '#dbe3ff', h: 0 })}
      <rect x="26" y="106" width="34" height="26" rx="6" fill="#dfe3ee" stroke="#fff" stroke-width="2"/>${T(70, 127, 'capa «detrás»: la mesa le tapa lo que queda bajo su borde', { s: 19, w: 800, c: '#fff', h: 0 })}
      <rect x="640" y="106" width="34" height="26" rx="6" fill="#b7e2f7" stroke="#fff" stroke-width="2"/>${T(684, 127, 'capa «encima» de la mesa', { s: 19, w: 800, c: '#fff', h: 0 })}</g>`;
    await pintar(svg(`<image href="${mesaLimpia}" width="${W}" height="${H}"/>` + mq.detras + `<image href="${mesaLimpia}" width="${W}" height="${H}" clip-path="url(#soloMesa)"/>` + mq.encima + notas + leyenda,
      DIFUSA + `<clipPath id="soloMesa"><rect x="0" y="${r1(m.borde)}" width="${W}" height="${H}"/></clipPath>`), path.join(dir, `maniqui-${id}.jpg`), { fondo: true, jpg: 80 });
  }
  if (solo.length) { await browser.close(); console.log(JSON.stringify(fichas, null, 1)); return; }
  // la lista de posturas que usa el juego para su botón de prueba «Rival»
  fs.writeFileSync(listaJs, `// Las posturas del maniquí de medidas, para el botón de prueba «Rival». Este archivo lo escribe herramientas/hacer-plantillas.js:
// no se edita a mano. «etiqueta» es dónde va la etiqueta de su gesto (parte del ancho y del alto del lienzo); «encima», si trae esa capa.
export const MANIQUI = {
${Object.entries(fichas).map(([id, f]) => `  ${id}: { titulo: ${JSON.stringify(POSTURAS[id].corto || f.titulo)}, etiqueta: ${JSON.stringify(f.etiqueta)}, encima: ${f.capas.length > 1} },`).join('\n')}
};
`);

  // ------------------------------------------------------------------ 6. la plantilla de pantalla completa
  const reposo = maniqui(POSTURAS.reposo, { tenue: true });
  const planoCuerpo = -9;                                           // a esta distancia del borde está el centro de su cuerpo
  let alturas = '';
  for (let h = 10; h <= 60; h += 10) { const y = P(0, h, planoCuerpo).y; alturas += L({ x: 692, y }, { x: 1196, y }, { c: CELESTE, w: 2, d: '10 8', o: 0.9 }) + T(684, y + 6, `${h} cm`, { s: 18, a: 'end', c: '#0d7fb0' }); }
  const yCoronilla = P(0, 51.1 + CABEZA, -7.5).y, yOjos = P(0, 50, -7.5 + CABEZA * 0.7).y, yHombros = P(0, 33, planoCuerpo).y;
  const k0 = P(0, 0, 0).k, kCuerpo = P(0, 30, planoCuerpo).k, kCabeza = P(0, 51, -7.5).k, kFila = P(0, 0, Z.fila).k, kCerca = P(0, 0, 40).k;
  const marca = (y, txt) => L({ x: 1090, y }, { x: 1118, y }, { c: ROSA, w: 4 }) + T(1124, y + 6, txt, { s: 18, c: '#c2337f' });
  // lo que ocupan los letreros del juego: solo el contorno, para que se vea lo que queda debajo
  const zonasLetreros = Object.entries({ placaRival: 'su nombre, su vida, su saco y su habilidad', notas: 'el turno y las ayudas (salen a ratos)', globo: 'su globo de texto (sale cuando habla)', placaYo: 'la vida, el saco y los descartes del jugador', botones: 'los botones del jugador' })
    .map(([id, txt]) => { const c = m.cajas[id], alto = id === 'notas' ? 310 : id === 'globo' ? 330 : c[3], ancho = id === 'botones' ? 450 : c[2], x = id === 'botones' ? W - 32 - ancho : c[0], y = id === 'botones' ? H - 40 - alto : c[1];
      return caja([x, y, ancho, alto], { f: '#ffffff', fo: 0.32, c: '#5b648c', w: 3, d: '10 8' }) + T(x + 14, y > m.borde ? y + alto - 14 : y + 28, txt, { s: 18, c: '#3d4670', h: 5 }); }).join('');
  const panel = (() => {                                             // arriba a la derecha (ahí el juego no pone nada): qué es esto y la escala
    const x = 1222, y = 26, lado = Z.dado * k0, xr = x + 22, yr = y + 196;
    let s = `<rect x="${x}" y="${y}" width="670" height="236" rx="20" fill="#fff" stroke="${TINTA}" stroke-width="3"/>`
      + T(xr, y + 40, 'PLANTILLA DE PANTALLA COMPLETA', { s: 25, w: 900, h: 0 }) + T(xr, y + 70, `Lienzo de ${W} × ${H} px: toda la pantalla del juego.`, { s: 18, w: 800, h: 0, c: '#3d4670' })
      + T(xr, y + 100, `Cámara: a ${r0(camCm.Y)} cm sobre la mesa y a ${r0(camCm.Z)} cm`, { s: 18, w: 600, h: 0, c: '#3d4670' }) + T(xr, y + 124, `de su borde, inclinada ${r0(m.camara.picado)}° hacia abajo. Lente de 35 mm.`, { s: 18, w: 600, h: 0, c: '#3d4670' })
      + T(xr, y + 150, 'Medidas en cm, para una chica de 1,55 m.', { s: 18, w: 600, h: 0, c: '#3d4670' });
    s += L({ x: xr, y: yr }, { x: xr + 30 * k0, y: yr }, { c: TINTA, w: 4 });
    for (let i = 0; i <= 3; i++) s += L({ x: xr + i * 10 * k0, y: yr - 9 }, { x: xr + i * 10 * k0, y: yr + 9 }, { c: TINTA, w: 4 }) + T(xr + i * 10 * k0, yr - 15, `${i * 10}`, { s: 16, a: 'middle', h: 0 });
    s += T(xr + 30 * k0 + 12, yr - 2, 'cm en el borde', { s: 16, h: 0 }) + T(xr + 30 * k0 + 12, yr + 17, `(10 cm = ${r0(10 * k0)} px)`, { s: 16, h: 0 });
    s += `<rect x="${r1(x + 670 - lado - 20)}" y="${r1(y + 236 - lado - 18)}" width="${r1(lado)}" height="${r1(lado)}" rx="16" fill="#8E6BFF" stroke="${TINTA}" stroke-width="4"/>` + T(x + 670 - lado / 2 - 20, y + 236 - lado / 2 - 22, 'un dado', { s: 19, a: 'middle', w: 900, h: 0, c: '#fff' }) + T(x + 670 - lado / 2 - 20, y + 236 - lado / 2 + 2, `12 cm`, { s: 19, a: 'middle', w: 900, h: 0, c: '#fff' }) + T(x + 670 - lado / 2 - 20, y + 236 - lado / 2 + 26, `${r0(lado)} px`, { s: 19, a: 'middle', w: 900, h: 0, c: '#fff' });
    return s;
  })();
  const fondos = [10, 20, 30, 40].filter(z => z < fondoPantalla).map(z => T(12, P(0, 0, z).y - 8, `${z} cm del borde`, { s: 18, c: '#fff', hc: TINTA, h: 6 })).join('');
  const plantilla = svg(`
    <rect width="${W}" height="${H}" fill="#fff"/><rect width="${W}" height="${r1(m.borde)}" fill="url(#cuadros)"/>
    ${alturas}
    ${reposo.detras}
    <image href="${mesaLimpia}" width="${W}" height="${H}" clip-path="url(#soloMesa)"/>
    <rect y="${r1(m.borde)}" width="${W}" height="${r1(H - m.borde)}" fill="#fff" opacity=".12"/>
    ${cuadricula({ color: '#ffffff', fuerte: 0.85, suave: 0.45, textos: false })}${zonasMesa()}
    ${[-80, -60, -40, 40, 60, 80].map(x => { const q = P(x, 0, 0.2); return T(q.x, q.y + 22, `${x > 0 ? '+' : '−'}${Math.abs(x)} cm`, { s: 16, c: '#fff', hc: TINTA, h: 5, a: 'middle' }); }).join('')}
    ${fondos}
    ${reposo.encima}
    ${lineaMesa({ w: 7 })}
    ${L({ x: W / 2, y: 0 }, { x: W / 2, y: m.borde }, { c: TINTA, w: 2, d: '4 10', o: 0.45 })}
    ${marca(yCoronilla, 'coronilla')}${marca(yOjos, 'ojos')}${marca(yHombros, 'hombros')}
    ${zonasLetreros}${panel}
    ${T(36, m.borde - 16, `BORDE DE LA MESA · y = ${r0(m.borde)} px`, { s: 22, w: 900, c: '#c2337f', a: 'start' })}
    ${T(W / 2, P(0, 22, planoCuerpo).y, 'silueta de ejemplo', { s: 18, a: 'middle', c: '#7a84a6', h: 0 })}${T(W / 2, P(0, 22, planoCuerpo).y + 24, '(bórrala)', { s: 18, a: 'middle', c: '#7a84a6', h: 0 })}
    ${T(684, P(0, 4, planoCuerpo).y, 'altura sobre la mesa ↑', { s: 16, a: 'end', c: '#0d7fb0' })}
  `, DIFUSA + `<clipPath id="soloMesa"><rect x="0" y="${r1(m.borde)}" width="${W}" height="${H}"/></clipPath>
    <pattern id="cuadros" width="${r1(10 * kCuerpo)}" height="${r1(10 * kCuerpo)}" x="${r1(W / 2)}" y="${r1(m.borde)}" patternUnits="userSpaceOnUse"><path d="M${r1(10 * kCuerpo)} 0H0V${r1(10 * kCuerpo)}" fill="none" stroke="#e3e8f5" stroke-width="1.5"/></pattern>`);
  await pintar(plantilla, path.join(dir, 'plantilla-pantalla-completa.jpg'), { fondo: true, jpg: 93 });
  await pintar(plantilla, path.join(dir, 'plantilla-pantalla-completa@2x.jpg'), { fondo: true, escala: 2, jpg: 90 });

  // ------------------------------------------------------------------ 7. en el juego: el maniquí y la cuadrícula, en un teléfono
  const telefono = { width: 844, height: 390 };
  for (const id of Object.keys(POSTURAS).filter(id => id === 'reposo' || fichas[id].capas.length > 1)) {       // en reposo y las que tocan la mesa
    const page = await abrir(telefono, 2, `pose=${id}&caras=5.5.2.c.e-2.3.4.c.s&lag=2#arcade`);
    await page.evaluate(frase => { window.__juego.rival.decir(frase, 0); for (const i of ['ayudaDado', 'dedoMano']) document.getElementById(i).hidden = true; }, POSTURAS[id].dice);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(dir, `en-el-juego-${id}.jpg`), type: 'jpeg', quality: 80 });
    await page.close();
  }
  const prueba = await abrir({ width: W, height: H }, 1, 'plantilla=1&caras=5.5.2.c.e-2.3.4.c.s&lag=2#arcade');
  await prueba.evaluate(() => { for (const id of ['globo', 'dedoMano', 'ayudaDado']) document.getElementById(id).hidden = true; });
  await prueba.screenshot({ path: path.join(dir, 'en-el-juego-plantilla.jpg'), type: 'jpeg', quality: 88 });
  const coincide = await prueba.evaluate(async () => {
    const { MESA } = await import('./js/escena.js'), { LIENZO } = await import('./js/rival.js'), j = window.__juego.mundo;
    const c = document.getElementById('capaRivalEncima').getBoundingClientRect();
    return { lienzoEnPantalla: [c.left, c.top, c.width, c.height].map(n => +n.toFixed(2)), lineaDelLienzo: +(c.top + c.height * LIENZO.mesa / LIENZO.alto).toFixed(2), bordeDeLaMesa: +j.aPantalla(0, 0.035, MESA.borde).y.toFixed(2) };
  });
  await prueba.close();
  await browser.close();

  const medidas = {
    lienzo: { ancho: W, alto: H, proporcion: '16:9', bordeDeLaMesaY: r1(m.borde), bordeDeLaMesa_pct: r1(100 * m.borde / H), centroX: W / 2 },
    escala: { cmPorUnidadDelJuego: CM, dado_cm: r1(Z.dado), dadoDeSuBandeja_cm: r1(Z.mini), mesaVisibleDeFondo_cm: r1(fondoPantalla), deLaTablaALaCoronilla_cm: r1(51.1 + CABEZA) },
    camara: { sobreLaMesa_cm: r1(camCm.Y), delBordeLejano_cm: r1(camCm.Z), picado_grados: r1(m.camara.picado), anguloVertical_grados: m.camara.fov, lenteEquivalente_mm: r0(12 / Math.tan(m.camara.fov * Math.PI / 360)),
      horizonteY_px: r0(horizonte), puntoDeFugaDeLaMesa: [W / 2, r0(horizonte)], anguloConQueVeSuCara_grados: r0(Math.atan2(camCm.Y - 50, camCm.Z + 7.5) * 180 / Math.PI) },
    pxPorCm: { enElBordeDeLaMesa: r1(k0), enSuCuerpo: r1(kCuerpo), enSuCabeza: r1(kCabeza), enLaLineaDelChoque: r1(kFila), aCuarentaCmDelBorde: r1(kCerca) },
    alturasEnSuPlano_px: Object.fromEntries([0, 10, 20, 30, 40, 50, 60].map(h => [`${h}cm`, r0(P(0, h, planoCuerpo).y)])),
    profundidadesEnLaMesa_px: Object.fromEntries([0, 10, 20, 30, 40].map(z => [`${z}cm`, r0(P(0, 0, z).y)])),
    zonasEnLaMesa_cm: { susDados: Z.bandejaRival, franjaDeLosDados: Z.tapete, lineaDelChoque: r1(Z.fila), manoDelJugador: Z.bandejaMia, apoyoDeManos: APOYO },
    letreros_px: m.cajas, posturas: fichas, comprobacion: coincide,
  };
  for (const o of [medidas.zonasEnLaMesa_cm.susDados, medidas.zonasEnLaMesa_cm.franjaDeLosDados, medidas.zonasEnLaMesa_cm.manoDelJugador]) for (const k in o) o[k] = r1(o[k]);
  fs.writeFileSync(path.join(dir, 'medidas.json'), JSON.stringify(medidas, null, 1) + '\n');
  console.log(JSON.stringify(medidas, null, 1));
})();
