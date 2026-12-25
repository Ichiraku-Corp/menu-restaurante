// La mesa en 3D: cámara, luces, la barra y el tapete donde caen los dados.
// La rival NO se dibuja aquí: va en una capa aparte, detrás de este lienzo transparente,
// y el borde lejano de la mesa la tapa de la cintura para abajo.
import * as T from '../lib/three.ichiraku.min.js';

export const MESA = {
  borde: -0.9,                                  // borde lejano de la mesa (donde se sienta la rival)
  tapete: { x: 1.6, z0: -0.67, z1: -0.33 },     // la franja donde caen los dados
  fila: -0.5,                                   // la línea del choque: mis dados a la izquierda, los de la rival a la derecha
  filaMano: -0.16, pasoMano: 0.29, mano: 5,     // mi mano: en fila, cerca de mí (hasta 5 dados van a su medida; con más se aprietan: ver ponerMano)
  maxMano: 9,                                   // los dados que pueden llegar a estar en mi mano (8, y uno más con la Señorita mochi)
  manoRival: { x: 0, z: -0.755, paso: 0.17, escala: 0.58 },      // la zona de los dados de la rival, delante de ella (la usan las plantillas del personaje)
};

// Tres niveles de calidad. El juego baja solo de nivel si el teléfono no llega a moverlo con soltura.
export const CALIDADES = [
  { nombre: 'calidad alta', dpr: 2, sombras: 1024 },
  { nombre: 'calidad media', dpr: 1.5, sombras: 512 },
  { nombre: 'modo liviano', dpr: 1, sombras: 0 },
];

function textura(ancho, alto, pintar) {
  const c = document.createElement('canvas');
  c.width = ancho; c.height = alto;
  pintar(c.getContext('2d'), ancho, alto);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// La textura del tapete de un aspecto (la usa también la exportación para Godot).
export function texturaTapete(aspecto, nombreRival) {
  const alto = Math.round(1024 * (MESA.tapete.z1 - MESA.tapete.z0) / (MESA.tapete.x * 2));
  return textura(2048, alto * 2, g => { g.scale(2, 2); aspecto.tapete(g, 1024, alto, nombreRival); });
}

// La bandeja donde descansa una mano de dados, con un hueco marcado para cada uno.
// ancho y alto: su tamaño en la mesa; paso: la distancia entre un dado y el siguiente; n: cuántos huecos; escala: su tamaño.
function texturaBandeja(aspecto, ancho, alto, paso, n = MESA.mano, escala = 1) {
  const b = aspecto.bandeja || { fondo: 'rgba(16,27,71,.62)', borde: 'rgba(255,255,255,.4)', hueco: 'rgba(255,255,255,.1)' };
  return textura(1024, Math.round(1024 * alto / ancho), (g, W, H) => {
    const m = H * 0.042;
    g.fillStyle = b.fondo; g.strokeStyle = b.borde; g.lineWidth = m;
    g.beginPath(); g.roundRect(m, m, W - 2 * m, H - 2 * m, H * 0.29); g.fill(); g.stroke();
    g.fillStyle = b.hueco;
    for (let i = 0; i < n; i++) { g.beginPath(); g.arc(W / 2 + (i - (n - 1) / 2) * W * paso / ancho, H / 2, H * 0.3 * escala, 0, 7); g.fill(); }
  });
}
const BANDEJA = { ancho: 1.59, alto: 0.3 };
function texturaAro() {
  return textura(128, 128, (g, W) => {
    const k = g.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W * 0.5);
    k.addColorStop(0, 'rgba(255,201,40,0)'); k.addColorStop(0.55, 'rgba(255,201,40,.95)'); k.addColorStop(0.8, 'rgba(255,201,40,.55)'); k.addColorStop(1, 'rgba(255,201,40,0)');
    g.fillStyle = k; g.fillRect(0, 0, W, W);
  });
}

export function crearEscena(lienzo, lienzoFondo, { nombreRival = 'Imo' } = {}) {
  const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  render.setClearColor(0x000000, 0);
  render.outputColorSpace = T.SRGBColorSpace;
  render.toneMapping = T.NoToneMapping;
  render.shadowMap.type = T.PCFShadowMap;

  const escena = new T.Scene();
  const camara = new T.PerspectiveCamera(38, 16 / 9, 0.1, 20);
  // La cámara mira la mesa desde arriba (40°): el número de arriba de cada dado se lee bien y,
  // como el borde lejano queda algo por debajo de la mitad de la pantalla, la rival se ve de la cintura para arriba.
  camara.position.set(0, 2.0, 1.2042);
  camara.lookAt(0, 0, -1.1793);
  camara.updateMatrixWorld(true);

  // Luz casi desde arriba y un poco desde atrás: la cara de arriba del dado queda clara y los lados, apagados.
  const cielo = new T.HemisphereLight(0xffffff, 0x6f7cba, 1.05);
  const sol = new T.DirectionalLight(0xfff4e0, 2.5);
  sol.position.set(-0.55, 4.0, -1.0);
  sol.target.position.set(0, 0, -0.3);
  sol.shadow.camera.left = -1.9; sol.shadow.camera.right = 1.9;
  sol.shadow.camera.top = 1.4; sol.shadow.camera.bottom = -1.4;
  sol.shadow.camera.near = 0.5; sol.shadow.camera.far = 8;
  sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.01; sol.shadow.radius = 3;
  escena.add(cielo, sol, sol.target);

  // La barra: el cuerpo, la tabla de arriba (que lleva el dibujo de cada aspecto) y el filo del borde lejano.
  const cuerpo = new T.Mesh(new T.BoxGeometry(7, 0.12, 2.2), new T.MeshLambertMaterial());
  cuerpo.position.set(0, -0.062, MESA.borde + 1.1);
  const sobre = new T.Mesh(new T.PlaneGeometry(7, 2.2), new T.MeshLambertMaterial());
  sobre.rotation.x = -Math.PI / 2; sobre.position.set(0, 0, MESA.borde + 1.1); sobre.receiveShadow = true;
  const filo = new T.Mesh(new T.BoxGeometry(7, 0.035, 0.07), new T.MeshLambertMaterial());
  filo.position.set(0, 0.0175, MESA.borde + 0.035);
  // El tapete donde caen los dados.
  const tp = MESA.tapete;
  const tapete = new T.Mesh(new T.PlaneGeometry(tp.x * 2, tp.z1 - tp.z0), new T.MeshLambertMaterial({ transparent: true, depthWrite: false }));
  tapete.rotation.x = -Math.PI / 2;
  tapete.position.set(0, 0.002, (tp.z0 + tp.z1) / 2);
  tapete.receiveShadow = true; tapete.renderOrder = 1;
  // La bandeja de la mano y un aro dorado debajo de cada dado elegido.
  const bandeja = new T.Mesh(new T.PlaneGeometry(BANDEJA.ancho, BANDEJA.alto), new T.MeshLambertMaterial({ transparent: true, depthWrite: false }));
  bandeja.rotation.x = -Math.PI / 2; bandeja.position.set(0, 0.002, MESA.filaMano); bandeja.receiveShadow = true; bandeja.renderOrder = 1;
  const matAro = new T.MeshBasicMaterial({ map: texturaAro(), transparent: true, depthWrite: false });
  const aros = Array.from({ length: MESA.maxMano }, (_, i) => {
    const a = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), matAro);
    a.rotation.x = -Math.PI / 2; a.position.set((i - (MESA.mano - 1) / 2) * MESA.pasoMano, 0.004, MESA.filaMano); a.renderOrder = 2; a.visible = false;
    return a;
  });
  // La mano puede tener 5, 6 o 7 dados: la bandeja mide lo mismo, así que con más dados van más juntos y más pequeños.
  const mano = { n: MESA.mano, paso: MESA.pasoMano, escala: 1 };
  function pintarBandeja() {
    if (!aspecto) return;
    if (bandeja.material.map) bandeja.material.map.dispose();
    bandeja.material.map = texturaBandeja(aspecto, BANDEJA.ancho, BANDEJA.alto, mano.paso, mano.n, mano.escala); bandeja.material.needsUpdate = true;
  }
  function ponerMano(n, paso = MESA.pasoMano, escala = 1) {
    if (n === mano.n && paso === mano.paso && escala === mano.escala) return;
    Object.assign(mano, { n, paso, escala });
    aros.forEach((a, i) => { a.position.x = (i - (n - 1) / 2) * paso; a.scale.setScalar(escala); if (i >= n) a.visible = false; });
    pintarBandeja();
  }
  const adornos = new T.Group();
  escena.add(cuerpo, sobre, filo, tapete, bandeja, ...aros, adornos);

  let calidad = CALIDADES[0], aspecto = null;
  const tam = { w: 1, h: 1 };
  const v = new T.Vector3();
  // De un punto de la mesa a un punto de la pantalla del juego (en píxeles).
  function aPantalla(x, y, z) {
    v.set(x, y, z).project(camara);
    return { x: (v.x * 0.5 + 0.5) * tam.w, y: (-v.y * 0.5 + 0.5) * tam.h };
  }

  function pintarFondo() {
    if (!aspecto) return;
    const escala = Math.min(window.devicePixelRatio || 1, 2);
    lienzoFondo.width = Math.round(tam.w * escala); lienzoFondo.height = Math.round(tam.h * escala);
    const g = lienzoFondo.getContext('2d');
    g.setTransform(escala, 0, 0, escala, 0, 0);
    aspecto.fondo(g, tam.w, tam.h, tam.h / 100, aPantalla(0, 0.035, MESA.borde).y);
  }
  function colocarAdornos() {
    // Los adornos van en las esquinas lejanas, fuera de la franja de los dados: se ven enteros en las pantallas anchas.
    const mitadVisible = 2.6 * Math.tan(T.MathUtils.degToRad(camara.fov / 2)) * camara.aspect;
    const x = Math.max(1.8, mitadVisible - 0.16);
    for (const o of adornos.children) { o.position.set(o.userData.lado * x, 0, -0.72); o.scale.setScalar(0.7); }
  }

  function ponerAspecto(a) {
    aspecto = a;
    cuerpo.material.color.set(a.canto);
    for (const malla of [sobre, tapete, bandeja]) if (malla.material.map) { malla.material.map.dispose(); malla.material.map = null; }
    pintarBandeja();
    sobre.material.color.set(a.sobre ? '#ffffff' : a.barra);
    if (a.sobre) {
      const t = textura(1024, 512, a.sobre);
      t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...(a.repetir || [1, 1]));
      sobre.material.map = t;
    }
    filo.material.color.set(a.filo);
    filo.material.emissive.set(a.filoBrilla ? a.filo : '#000000');
    tapete.material.map = texturaTapete(a, nombreRival);
    tapete.material.emissive.set(a.tapeteBrilla ? '#ffffff' : '#000000');
    tapete.material.emissiveMap = a.tapeteBrilla ? tapete.material.map : null;
    tapete.material.emissiveIntensity = a.tapeteBrilla || 0;
    cielo.color.set(a.luz.cielo); cielo.groundColor.set(a.luz.suelo); cielo.intensity = a.luz.ambiente;
    sol.color.set(a.luz.sol); sol.intensity = a.luz.fuerza;
    for (const o of [...adornos.children]) {
      adornos.remove(o);
      o.traverse(m => { if (m.geometry) m.geometry.dispose(); for (const mt of [].concat(m.material || [])) { if (mt.map) mt.map.dispose(); mt.dispose(); } });
    }
    if (a.objetos) for (const [objeto, lado] of a.objetos(T)) { objeto.userData.lado = lado; adornos.add(objeto); }
    escena.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
    colocarAdornos(); pintarFondo();
  }

  function ponerCalidad(c) {
    calidad = c;
    render.setPixelRatio(Math.min(window.devicePixelRatio || 1, c.dpr));
    render.setSize(tam.w, tam.h, false);
    const conSombra = c.sombras > 0;
    if (conSombra && sol.shadow.mapSize.x !== c.sombras) {
      sol.shadow.mapSize.set(c.sombras, c.sombras);
      if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; }
    }
    sol.castShadow = conSombra;
    render.shadowMap.enabled = conSombra;
    render.shadowMap.needsUpdate = true;
    escena.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
  }

  function ajustar(w, h) {
    tam.w = w; tam.h = h;
    const asp = w / h;
    // Con pantallas menos anchas que 16:9 se abre el ángulo para que el tapete siga entrando completo.
    const mitad169 = Math.atan(Math.tan(T.MathUtils.degToRad(19)) * 16 / 9);
    camara.fov = asp >= 16 / 9 ? 38 : T.MathUtils.radToDeg(2 * Math.atan(Math.tan(mitad169) / asp));
    camara.aspect = asp;
    camara.updateProjectionMatrix();
    camara.updateMatrixWorld(true);
    render.setPixelRatio(Math.min(window.devicePixelRatio || 1, calidad.dpr));
    render.setSize(w, h, false);
    colocarAdornos(); pintarFondo();
  }

  // Cuánta mesa se ve hacia cada lado a la altura de un punto (para que los dados lanzados no se salgan de la pantalla).
  const frente = new T.Vector3();
  function mitadVisible(y, z) {
    camara.getWorldDirection(frente);
    const fondo = v.set(0, y, z).sub(camara.position).dot(frente);
    return fondo * Math.tan(T.MathUtils.degToRad(camara.fov / 2)) * camara.aspect;
  }

  // Al revés que aPantalla: el punto del espacio que se ve en (px, py) de la pantalla, tan lejos de la cámara como (x, y, z).
  // Sirve para que un dado vuele hasta un letrero de la pantalla (su saco) y vuelva de él.
  const rayo = new T.Vector3();
  function alFondoDe(px, py, x, y, z) {
    camara.getWorldDirection(frente);
    const fondo = v.set(x, y, z).sub(camara.position).dot(frente);
    rayo.set(px / tam.w * 2 - 1, -(py / tam.h * 2 - 1), 0.5).unproject(camara).sub(camara.position);
    const k = fondo / rayo.dot(frente);
    return { x: camara.position.x + rayo.x * k, y: camara.position.y + rayo.y * k, z: camara.position.z + rayo.z * k };
  }

  return {
    T, render, escena, camara, ajustar, ponerCalidad, ponerAspecto, aPantalla, alFondoDe, mitadVisible,
    marcarRanura(i, si) { if (aros[i]) aros[i].visible = si && i < mano.n; }, ponerMano,
    get calidad() { return calidad; },
    get aspecto() { return aspecto; },
    dibujar() { render.render(escena, camara); },
  };
}
