// Los aspectos de la mesa. Cada uno dice cómo se pinta el fondo, la barra, el tapete, los dados y qué adornos lleva.
// Todo está dibujado por código (no hay imágenes de terceros): cambiar un color o un adorno es cambiar una línea.

const C = { noche: '#1B2D6B', noche2: '#101b47', tinta: '#18244f', rosa: '#EA5BA6', celeste: '#2FB2E8', oro: '#FFC928', miso: '#F38C32', dango: '#EC6EA0', imo: '#F5BE14', crema: '#FAF6F0' };

// ---------- utilidades de dibujo ----------
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function degradado(g, W, H, paradas) {
  const k = g.createLinearGradient(0, 0, 0, H);
  for (const [p, c] of paradas) k.addColorStop(p, c);
  g.fillStyle = k; g.fillRect(0, 0, W, H);
}
function halo(g, x, y, r, hex, a) {
  const k = g.createRadialGradient(x, y, 0, x, y, r);
  k.addColorStop(0, rgba(hex, a)); k.addColorStop(1, rgba(hex, 0));
  g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function corazon(g, x, y, s, color) {
  g.fillStyle = color; g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.6, y - s * 1.1, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.6, y - s * 1.1, x + s * 1.5, y - s * 0.2, x, y + s * 0.9);
  g.fill();
}
function destello(g, x, y, r, color) {
  g.fillStyle = color; g.beginPath();
  g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill();
}
// Trazo de tubo de neón: un borde ancho con brillo y un hilo blanco encima.
function neon(g, trazar, color, grosor) {
  g.save(); g.lineJoin = g.lineCap = 'round';
  g.shadowColor = color; g.shadowBlur = grosor * 3.2; g.strokeStyle = color; g.lineWidth = grosor;
  trazar(); g.stroke(); g.stroke();
  g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = grosor * 0.34;
  trazar(); g.stroke(); g.restore();
}
// Marco común del tapete: forma redondeada, borde, raya del medio y el letrero de cada lado: a la izquierda caen mis
// dados; a la derecha bajan los dados de la casilla de la rival que toca en esa jugada (va su nombre).
function marcoTapete(g, W, H, { borde, raya, letras, nombre, radio = 34, grosor = 5 }) {
  g.lineWidth = grosor; g.strokeStyle = borde;
  g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, radio - 10); g.stroke();
  g.setLineDash([12, 11]); g.lineWidth = 3; g.strokeStyle = raya;
  g.beginPath(); g.moveTo(W / 2, 30); g.lineTo(W / 2, H - 30); g.stroke(); g.setLineDash([]);
  g.fillStyle = letras; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${Math.round(H * 0.3)}px Poppins, sans-serif`;
  g.fillText('TÚ', W * 0.2, H * 0.53); g.fillText(String(nombre || 'RIVAL').toUpperCase(), W * 0.8, H * 0.53);
}
function recortar(g, W, H, radio = 34) { g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, radio); g.clip(); }

// ---------- adornos 3D sencillos ----------
function lienzo(w, h, pintar) { const c = document.createElement('canvas'); c.width = w; c.height = h; pintar(c.getContext('2d'), w, h); return c; }
function disco(T, radio, y, pintar) {
  const t = new T.CanvasTexture(lienzo(256, 256, pintar)); t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.CircleGeometry(radio, 28), new T.MeshLambertMaterial({ map: t }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; return m;
}
const mate = (T, color, extra) => new T.MeshLambertMaterial({ color, ...extra });
function torno(T, perfil, color) {
  const m = new T.Mesh(new T.LatheGeometry(perfil.map(([r, y]) => new T.Vector2(r, y)), 28), mate(T, color, { side: T.DoubleSide }));
  m.castShadow = true; return m;
}
function aro(T, radio, grosor, y, color) {
  const m = new T.Mesh(new T.TorusGeometry(radio, grosor, 6, 28), mate(T, color)); m.rotation.x = Math.PI / 2; m.position.y = y; return m;
}
function palito(T, largo, grosor, color) { const m = new T.Mesh(new T.CylinderGeometry(grosor, grosor, largo, 6), mate(T, color)); m.rotation.z = Math.PI / 2; m.castShadow = true; return m; }

function tazonDeRamen(T) {
  const g = new T.Group();
  g.add(torno(T, [[0.0, 0.0], [0.11, 0.0], [0.135, 0.02], [0.225, 0.14], [0.25, 0.18]], '#fbf8f0'));
  g.add(aro(T, 0.25, 0.009, 0.18, C.noche));
  g.add(disco(T, 0.238, 0.158, (c, W) => {
    const k = c.createRadialGradient(W / 2, W / 2, 10, W / 2, W / 2, W / 2);
    k.addColorStop(0, '#f0b65a'); k.addColorStop(1, '#c9772b'); c.fillStyle = k; c.fillRect(0, 0, W, W);
    c.strokeStyle = '#ffe9a6'; c.lineWidth = 5; c.lineCap = 'round';              // los fideos
    for (let i = 0; i < 9; i++) { c.beginPath(); for (let x = 30; x < W - 30; x += 6) { const y = 78 + i * 11 + Math.sin(x / 17 + i) * 7; x === 30 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(176, 92, 34, 26, -0.4, 0, 7); c.fill();          // medio huevo
    c.fillStyle = C.miso; c.beginPath(); c.arc(178, 92, 14, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(92, 176, 24, 0, 7); c.fill();                        // naruto
    c.strokeStyle = C.dango; c.lineWidth = 5; c.beginPath(); for (let a = 0; a < 11; a += 0.2) { const r = a * 1.7; c.lineTo(92 + Math.cos(a) * r, 176 + Math.sin(a) * r); } c.stroke();
    c.fillStyle = '#1f3d2b'; c.fillRect(150, 150, 46, 62);                                           // alga
    c.fillStyle = '#7ec26a'; for (let i = 0; i < 16; i++) c.fillRect(60 + (i * 53) % 120, 54 + (i * 37) % 60, 9, 5);   // cebollín
  }));
  const p1 = palito(T, 0.52, 0.007, '#7a4a25'), p2 = palito(T, 0.52, 0.007, '#7a4a25');
  p1.position.set(0.02, 0.195, 0.05); p1.rotation.y = 0.5; p2.position.set(0.05, 0.195, 0.02); p2.rotation.y = 0.62;
  g.add(p1, p2);
  return g;
}
function vasoDeTe(T) {
  const g = new T.Group();
  g.add(torno(T, [[0.0, 0.0], [0.058, 0.0], [0.066, 0.02], [0.078, 0.125]], '#2f4f8f'));
  g.add(aro(T, 0.078, 0.005, 0.125, '#fbf8f0'));
  g.add(disco(T, 0.073, 0.108, (c, W) => { c.fillStyle = '#a9c95a'; c.fillRect(0, 0, W, W); c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(90, 90, 40, 0, 7); c.fill(); }));
  return g;
}
function platoDeDango(T) {
  const g = new T.Group();
  g.add(torno(T, [[0.0, 0.0], [0.13, 0.0], [0.2, 0.022]], '#ffffff'));
  g.add(aro(T, 0.2, 0.006, 0.022, C.rosa));
  const palo = palito(T, 0.44, 0.006, '#d9b98a'); palo.position.set(0, 0.07, 0); palo.rotation.y = 0.35; g.add(palo);
  ['#F4A6C6', '#ffffff', '#B8DE8E'].forEach((color, i) => {
    const b = new T.Mesh(new T.SphereGeometry(0.056, 18, 12), mate(T, color)); b.castShadow = true;
    const d = (i - 1) * 0.112; b.position.set(Math.cos(0.35) * d, 0.07, -Math.sin(0.35) * d); g.add(b);
  });
  return g;
}
function tazaConCorazon(T) {
  const g = new T.Group();
  g.add(torno(T, [[0.0, 0.0], [0.1, 0.0], [0.135, 0.016]], '#ffffff'));
  const taza = torno(T, [[0.0, 0.016], [0.055, 0.016], [0.07, 0.04], [0.084, 0.115]], '#ffffff'); g.add(taza);
  g.add(aro(T, 0.084, 0.005, 0.115, C.rosa));
  g.add(disco(T, 0.079, 0.1, (c, W) => { c.fillStyle = '#c98f5c'; c.fillRect(0, 0, W, W); corazon(c, W / 2, W / 2 + 6, 46, '#fff3e2'); }));
  const asa = new T.Mesh(new T.TorusGeometry(0.036, 0.009, 6, 14, Math.PI), mate(T, '#ffffff')); asa.rotation.z = -Math.PI / 2; asa.position.set(0.082, 0.07, 0); g.add(asa);
  return g;
}
function fichas(T) {
  const g = new T.Group();
  const geo = new T.CylinderGeometry(0.058, 0.058, 0.014, 20), cara = mate(T, C.oro), canto = mate(T, '#c99400');
  [[0, 0, 7], [0.13, 0.05, 4], [0.05, 0.14, 2]].forEach(([x, z, n]) => {
    for (let i = 0; i < n; i++) { const f = new T.Mesh(geo, [canto, cara, cara]); f.castShadow = true; f.position.set(x + Math.sin(i * 2.1) * 0.006, 0.007 + i * 0.0142, z + Math.cos(i * 1.7) * 0.006); g.add(f); }
  });
  return g;
}
function vasoDeRefresco(T) {
  const g = new T.Group();
  const t = new T.CanvasTexture(lienzo(128, 64, (c, W, H) => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = C.rosa; for (let x = 0; x < W; x += 32) c.fillRect(x, 0, 16, H); })); t.colorSpace = T.SRGBColorSpace;
  const vaso = new T.Mesh(new T.CylinderGeometry(0.07, 0.054, 0.2, 20), new T.MeshLambertMaterial({ map: t })); vaso.position.y = 0.1; vaso.castShadow = true; g.add(vaso);
  const tapa = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.012, 20), mate(T, '#f2f4ff')); tapa.position.y = 0.206; g.add(tapa);
  const pitillo = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.2, 6), mate(T, C.celeste)); pitillo.position.set(0.02, 0.28, 0); pitillo.rotation.z = -0.25; g.add(pitillo);
  return g;
}

// ---------- los aspectos ----------
export const ASPECTOS = {
  // La mesa de la prueba técnica: lisa y con los colores de la marca.
  prueba: {
    nombre: 'Mesa de prueba',
    fondo(g, W, H, u) {
      degradado(g, W, H, [[0, '#24388a'], [0.55, C.noche], [1, C.noche2]]);
      g.fillStyle = 'rgba(255,255,255,.08)';
      for (let y = 2.3 * u; y < H; y += 4.6 * u) for (let x = 2.3 * u; x < W; x += 4.6 * u) { g.beginPath(); g.arc(x, y, 0.42 * u, 0, 7); g.fill(); }
      halo(g, W / 2, H * 0.28, 44 * u, C.imo, 0.34);
    },
    barra: C.crema, canto: '#e4dccd', filo: C.rosa,
    tapete(g, W, H, nombre) {
      g.save(); recortar(g, W, H); g.fillStyle = C.noche; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.07)';
      for (let y = 22; y < H; y += 30) for (let x = 22 + ((y / 30) % 2) * 15; x < W; x += 30) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
      g.restore();
      marcoTapete(g, W, H, { borde: C.oro, raya: 'rgba(47,178,232,.75)', letras: 'rgba(255,255,255,.2)', nombre });
    },
    dado: { cuerpo: '#ffffff', tinta: C.noche }, dadoRival: { cuerpo: C.imo, tinta: C.noche },
    luz: { cielo: 0xffffff, suelo: 0x6f7cba, ambiente: 1.05, sol: 0xfff4e0, fuerza: 2.5 },
  },

  // A · Barra de ramen de noche: madera, farolitos y cortinas.
  ramen: {
    nombre: 'Barra de ramen',
    fondo(g, W, H, u, yB) {
      degradado(g, W, H, [[0, '#1d2c70'], [0.5, '#16225a'], [1, '#0d143a']]);
      g.fillStyle = 'rgba(255,255,255,.022)'; for (let x = 0; x < W; x += 9 * u) g.fillRect(x, 0, 4.5 * u, yB);       // listones de la pared
      halo(g, W / 2, yB - 20 * u, 50 * u, C.oro, 0.2);
      // repisa del fondo, justo encima de la mesa, con tazones y botellas
      const repisa = yB - 3.3 * u;
      const tazon = (x, w, banda) => { const y = repisa - w * 0.36; g.fillStyle = '#f1e6d2'; g.beginPath(); g.ellipse(x, y, w / 2, w * 0.36, 0, 0, Math.PI); g.fill(); g.fillStyle = banda; g.fillRect(x - w / 2, y, w, 0.8 * u); };
      const botella = (x, alto, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x - 1.5 * u, repisa - alto, 3 * u, alto, 0.8 * u); g.fill(); g.fillRect(x - 0.6 * u, repisa - alto - 1.6 * u, 1.2 * u, 2 * u); };
      for (const lado of [-1, 1]) {
        const x0 = W / 2 + lado * (W * 0.5 - 22 * u);
        tazon(x0 - 9 * u, 8 * u, C.miso); tazon(x0, 8 * u, '#2a44a6'); tazon(x0 + 9 * u, 8 * u, C.miso);
        botella(x0 + lado * 16 * u, 7 * u, '#3b2415'); botella(x0 + lado * 20 * u, 5.4 * u, '#7a1f1f');
      }
      g.fillStyle = '#4a2c18'; g.fillRect(0, repisa, W, 2.3 * u); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, repisa + 2.3 * u, W, 1 * u);
      // viga y cortinas
      g.fillStyle = '#4a2c18'; g.fillRect(0, 0, W, 4.6 * u); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 4.6 * u, W, 0.7 * u);
      const pano = 23 * u, n = Math.ceil(W / pano) + 1, x1 = W / 2 - (n * pano) / 2;
      for (let i = 0; i < n; i++) {
        const x = x1 + i * pano, k = g.createLinearGradient(0, 4.6 * u, 0, 16 * u);
        k.addColorStop(0, '#2a44a6'); k.addColorStop(1, '#213a92'); g.fillStyle = k;
        g.beginPath(); g.roundRect(x + 0.5 * u, 4.6 * u, pano - 1 * u, 11.5 * u, [0, 0, 1.2 * u, 1.2 * u]); g.fill();
        g.strokeStyle = C.crema; g.lineWidth = 0.9 * u; g.beginPath(); g.arc(x + pano / 2, 10.2 * u, 2.7 * u, 0, 7); g.stroke();
      }
      // farolitos
      g.globalCompositeOperation = 'lighter';
      const faroles = [[0.27, 25], [0.73, 25], [0.055, 37], [0.945, 37]];
      for (const [fx, fy] of faroles) halo(g, W * fx, fy * u, 26 * u, C.miso, 0.34);
      g.globalCompositeOperation = 'source-over';
      for (const [fx, fy] of faroles) {
        const x = W * fx, y = fy * u, rx = 4.8 * u, ry = 6.2 * u;
        g.strokeStyle = '#2a190d'; g.lineWidth = 0.35 * u; g.beginPath(); g.moveTo(x, 4.6 * u); g.lineTo(x, y - ry); g.stroke();
        const k = g.createRadialGradient(x, y, 0.5 * u, x, y, ry);
        k.addColorStop(0, '#ffe08a'); k.addColorStop(0.55, C.miso); k.addColorStop(1, '#c4501c'); g.fillStyle = k;
        g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(120,40,10,.35)'; g.lineWidth = 0.22 * u;
        for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(x, y + i * 1.5 * u, rx * Math.sqrt(1 - (i * 1.5 * u / ry) ** 2), 0.5 * u, 0, 0, Math.PI); g.stroke(); }
        g.fillStyle = '#20140c'; g.fillRect(x - 2.2 * u, y - ry - 0.9 * u, 4.4 * u, 1.3 * u); g.fillRect(x - 2.2 * u, y + ry - 0.4 * u, 4.4 * u, 1.3 * u);
      }
    },
    barra: '#c98b4e', canto: '#8a5a2e', filo: '#d9602b',
    sobre(g, W, H) {                                               // tablones de madera
      const tonos = ['#c98b4e', '#c18246', '#cf9357', '#bf7f43', '#c98b4e', '#c5874a'];
      const alto = H / tonos.length;
      tonos.forEach((t, i) => { g.fillStyle = t; g.fillRect(0, i * alto, W, alto); });
      let s = 11; const azar = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let i = 0; i < 260; i++) {                              // la veta
        const y = azar() * H, x = azar() * W, largo = 120 + azar() * 380;
        g.strokeStyle = azar() < 0.5 ? 'rgba(90,50,20,.13)' : 'rgba(255,225,170,.11)'; g.lineWidth = 1 + azar() * 2;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + largo / 3, y + (azar() - 0.5) * 9, x + largo * 0.66, y + (azar() - 0.5) * 9, x + largo, y); g.stroke();
      }
      g.fillStyle = 'rgba(60,30,10,.4)'; for (let i = 1; i < tonos.length; i++) g.fillRect(0, i * alto - 1.5, W, 3);     // juntas
      g.fillRect(0, 0, 3, H);
    },
    repetir: [2, 1],
    tapete(g, W, H, nombre) {
      g.save(); recortar(g, W, H); g.fillStyle = '#17265f'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.075)'; g.lineWidth = 3;   // olas, como las telas japonesas
      for (let f = 0; f * 30 < H + 60; f++) for (let x = (f % 2) * 30; x < W + 60; x += 60) for (const r of [28, 18, 8]) { g.beginPath(); g.arc(x, f * 30, r, Math.PI, 0); g.stroke(); }
      g.restore();
      marcoTapete(g, W, H, { borde: C.oro, raya: 'rgba(250,246,240,.6)', letras: 'rgba(255,255,255,.24)', nombre });
    },
    dado: { cuerpo: '#fff7e6', tinta: C.noche }, dadoRival: { cuerpo: C.imo, tinta: C.noche },
    luz: { cielo: 0xfff1dc, suelo: 0x6b5a7a, ambiente: 1.0, sol: 0xffd7a3, fuerza: 2.6 },
    objetos: T => [[tazonDeRamen(T), -1], [vasoDeTe(T), 1]],
  },

  // B · Café dulce: mantel de cuadritos, toldo y banderines pastel.
  cafe: {
    nombre: 'Café dulce',
    fondo(g, W, H, u, yB) {
      degradado(g, W, H, [[0, '#FFEAF3'], [1, '#FFD6E7']]);
      g.fillStyle = 'rgba(234,91,166,.11)'; for (let x = 0; x < W; x += 12 * u) g.fillRect(x, 0, 6 * u, yB);
      // ventana redonda detrás de la rival
      const vx = W / 2, vy = yB - 21 * u, vr = 31 * u;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(vx, vy, vr + 2.2 * u, 0, 7); g.fill();
      const k = g.createLinearGradient(0, vy - vr, 0, vy + vr); k.addColorStop(0, '#BFEAFA'); k.addColorStop(1, '#E9F8FE');
      g.fillStyle = k; g.beginPath(); g.arc(vx, vy, vr, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.85)';
      for (const [nx, ny, s] of [[-17, -11, 1], [15, -16, 0.8], [20, 2, 0.6]]) { g.beginPath(); g.ellipse(vx + nx * u, vy + ny * u, 7 * s * u, 3 * s * u, 0, 0, 7); g.ellipse(vx + (nx + 4 * s) * u, vy + (ny - 2 * s) * u, 4.5 * s * u, 3.2 * s * u, 0, 0, 7); g.fill(); }
      // zócalo
      const yz = yB - 8.5 * u; g.fillStyle = '#fff'; g.fillRect(0, yz, W, 9 * u); g.fillStyle = rgba(C.rosa, 0.55); g.fillRect(0, yz, W, 0.7 * u);
      g.fillStyle = rgba(C.celeste, 0.45); for (let x = 3 * u; x < W; x += 6 * u) { g.beginPath(); g.arc(x, yz + 4.6 * u, 0.8 * u, 0, 7); g.fill(); }
      // banderines
      const colores = [C.rosa, C.celeste, C.oro, '#ffffff'];
      const cuerda = x => 13 * u + Math.sin(Math.PI * x / W) * 5 * u;
      g.strokeStyle = rgba(C.tinta, 0.45); g.lineWidth = 0.3 * u; g.beginPath(); for (let x = 0; x <= W; x += 4 * u) g.lineTo(x, cuerda(x)); g.stroke();
      for (let x = 2 * u, i = 0; x < W; x += 7.2 * u, i++) { const y = cuerda(x + 2.6 * u); g.fillStyle = colores[i % 4]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5.2 * u, y); g.lineTo(x + 2.6 * u, y + 6 * u); g.closePath(); g.fill(); g.strokeStyle = rgba(C.tinta, 0.18); g.stroke(); }
      // toldo festoneado
      for (let x = 0, i = 0; x < W; x += 9 * u, i++) { g.fillStyle = i % 2 ? '#ffffff' : C.rosa; g.fillRect(x, 0, 9 * u, 7 * u); g.beginPath(); g.arc(x + 4.5 * u, 7 * u, 4.5 * u, 0, Math.PI); g.fill(); }
      g.fillStyle = 'rgba(24,36,79,.10)'; g.fillRect(0, 0, W, 1 * u);
      // corazones y destellos
      for (const [px, py, s] of [[0.2, 30, 2], [0.31, 40, 1.3], [0.69, 41, 1.5], [0.8, 31, 2.1], [0.1, 41, 1.2], [0.92, 42, 1.3]]) corazon(g, W * px, py * u, s * u, rgba(C.rosa, 0.55));
      for (const [px, py, s] of [[0.25, 22, 2.2], [0.75, 23, 2.4], [0.14, 34, 1.6], [0.87, 35, 1.7], [0.36, 31, 1.3], [0.64, 30, 1.4]]) destello(g, W * px, py * u, s * u, C.oro);
    },
    barra: '#ffffff', canto: '#f3c6da', filo: C.celeste,
    sobre(g, W, H) {                                               // mantel de cuadritos
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(234,91,166,.30)';
      for (let x = 0; x < W; x += 64) g.fillRect(x, 0, 32, H);
      for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 32);
    },
    repetir: [10, 6.3],
    tapete(g, W, H, nombre) {
      g.fillStyle = '#ffffff';                                      // el borde de encaje: una fila de bolitas
      for (let x = 22; x <= W - 22; x += 20) for (const y of [11, H - 11]) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); }
      for (let y = 22; y <= H - 22; y += 20) for (const x of [11, W - 11]) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); }
      g.save(); g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, 24); g.clip();
      g.fillStyle = '#7DD3F5'; g.fillRect(0, 0, W, H);
      for (let y = 44, f = 0; y < H; y += 52, f++) for (let x = 40 + (f % 2) * 34; x < W; x += 68) corazon(g, x, y, 9, 'rgba(255,255,255,.32)');
      g.restore();
      marcoTapete(g, W, H, { borde: '#ffffff', raya: rgba(C.rosa, 0.9), letras: 'rgba(255,255,255,.75)', nombre, radio: 30, grosor: 4 });
    },
    dado: { cuerpo: '#ffffff', tinta: '#D13A8A' }, dadoRival: { cuerpo: '#FFE07A', tinta: C.noche },
    bandeja: { fondo: 'rgba(234,91,166,.5)', borde: 'rgba(255,255,255,.9)', hueco: 'rgba(255,255,255,.35)' },
    luz: { cielo: 0xffffff, suelo: 0xd9b7cc, ambiente: 1.25, sol: 0xffffff, fuerza: 2.2 },
    objetos: T => [[platoDeDango(T), -1], [tazaConCorazon(T), 1]],
  },

  // C · Sala de juegos: luces de neón, rejilla y fichas.
  arcade: {
    nombre: 'Sala de juegos',
    fondo(g, W, H, u, yB) {
      degradado(g, W, H, [[0, '#060920'], [0.55, '#10144a'], [1, '#1b1f6e']]);
      // sol retro detrás de la rival
      const yh = yB - 15 * u, sr = 27 * u;
      g.save(); g.beginPath(); g.rect(0, 0, W, yh); g.clip();
      const k = g.createLinearGradient(0, yh - sr, 0, yh); k.addColorStop(0, C.oro); k.addColorStop(1, C.rosa);
      g.fillStyle = k; g.beginPath(); g.arc(W / 2, yh, sr, 0, 7); g.fill();
      g.fillStyle = '#10144a'; for (let i = 0; i < 6; i++) g.fillRect(W / 2 - sr, yh - (1.2 + i * 3.6) * u, sr * 2, (1.9 - i * 0.24) * u);
      g.restore();
      halo(g, W / 2, yh, 46 * u, C.rosa, 0.2);
      // rejilla del piso, en perspectiva
      g.save(); g.beginPath(); g.rect(0, yh, W, yB - yh); g.clip();
      g.fillStyle = '#0b0e30'; g.fillRect(0, yh, W, yB - yh);
      g.strokeStyle = rgba(C.celeste, 0.55); g.lineWidth = 0.22 * u; g.shadowColor = C.celeste; g.shadowBlur = 1.2 * u;
      for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 2.2 * u, yh); g.lineTo(W / 2 + i * 13 * u, yB); g.stroke(); }
      for (let i = 0; i < 7; i++) { const y = yh + (yB - yh) * Math.pow(i / 6, 1.9); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.restore();
      // letreros de neón
      g.save(); g.translate(W * 0.235, 26 * u); g.rotate(-0.16);
      neon(g, () => { g.beginPath(); g.roundRect(-6.5 * u, -6.5 * u, 13 * u, 13 * u, 2.6 * u); }, C.celeste, 0.9 * u);
      for (const [px, py] of [[-3.2, -3.2], [3.2, -3.2], [0, 0], [-3.2, 3.2], [3.2, 3.2]]) neon(g, () => { g.beginPath(); g.arc(px * u, py * u, 0.9 * u, 0, 7); }, C.celeste, 0.7 * u);
      g.restore();
      g.save(); g.translate(W * 0.77, 28 * u); g.rotate(0.1); g.font = `900 ${15 * u}px Poppins, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.shadowColor = C.rosa; g.shadowBlur = 3 * u; g.strokeStyle = C.rosa; g.lineWidth = 0.9 * u; g.strokeText('GG', 0, 0); g.strokeText('GG', 0, 0);
      g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 0.3 * u; g.strokeText('GG', 0, 0); g.restore();
      for (const [px, py, s] of [[0.1, 38, 1.7], [0.36, 12, 1.3], [0.63, 13, 1.5], [0.91, 40, 1.8]]) { g.save(); g.shadowColor = C.oro; g.shadowBlur = 2 * u; destello(g, W * px, py * u, s * u, C.oro); g.restore(); }
      g.fillStyle = 'rgba(255,255,255,.03)'; for (let y = 0; y < yB; y += 0.9 * u) g.fillRect(0, y, W, 0.3 * u);     // líneas de pantalla vieja
    },
    barra: '#141a45', canto: '#0b0f2c', filo: C.celeste, filoBrilla: true,
    sobre(g, W, H) {
      g.fillStyle = '#141a45'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(47,178,232,.16)'; g.lineWidth = 2;
      for (let x = 0; x <= W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y <= H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    },
    repetir: [6, 3.8],
    tapete(g, W, H, nombre) {
      g.save(); recortar(g, W, H); g.fillStyle = '#080b26'; g.fillRect(0, 0, W, H);
      g.strokeStyle = rgba(C.celeste, 0.3); g.lineWidth = 2;
      for (let x = 32; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 16; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.restore();
      neon(g, () => { g.beginPath(); g.roundRect(18, 18, W - 36, H - 36, 22); }, C.rosa, 6);
      g.save(); g.shadowColor = C.oro; g.shadowBlur = 10; g.setLineDash([12, 11]); g.lineWidth = 3; g.strokeStyle = C.oro;
      g.beginPath(); g.moveTo(W / 2, 34); g.lineTo(W / 2, H - 34); g.stroke(); g.restore();
      g.save(); g.shadowColor = C.celeste; g.shadowBlur = 12; g.fillStyle = 'rgba(160,230,255,.8)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${Math.round(H * 0.3)}px Poppins, sans-serif`;
      g.fillText('TÚ', W * 0.2, H * 0.53); g.fillText(String(nombre || 'RIVAL').toUpperCase(), W * 0.8, H * 0.53); g.restore();
    },
    tapeteBrilla: 0.85,
    dado: { cuerpo: '#8E6BFF', tinta: '#ffffff' }, dadoRival: { cuerpo: C.imo, tinta: C.noche },
    bandeja: { fondo: 'rgba(8,11,38,.7)', borde: 'rgba(47,178,232,.9)', hueco: 'rgba(47,178,232,.16)' },
    luz: { cielo: 0xdfe6ff, suelo: 0x5a4f9a, ambiente: 1.25, sol: 0xf2f5ff, fuerza: 2.6 },
    objetos: T => [[fichas(T), -1], [vasoDeRefresco(T), 1]],
  },
};

export const ORDEN_ASPECTOS = ['prueba', 'ramen', 'cafe', 'arcade'];
