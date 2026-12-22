// La mesa en 3D: cámara, luces, la barra y el tapete donde caen los dados.
// La rival NO se dibuja aquí: va en una capa aparte, detrás de este lienzo transparente,
// y el borde lejano de la mesa la tapa de la cintura para abajo.
import * as T from '../lib/three.ichiraku.min.js';

export const MESA = {
  borde: -0.9,                                  // borde lejano de la mesa (donde se sienta la rival)
  tapete: { x: 1.05, z0: -0.80, z1: -0.03 },    // zona donde caen los dados
  filaMia: -0.21, filaRival: -0.58,             // dónde quedan los dados de cada quien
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
  return textura(1024, 512, (g, W, H) => aspecto.tapete(g, W, H, nombreRival));
}

export function crearEscena(lienzo, lienzoFondo, { nombreRival = 'Imo' } = {}) {
  const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  render.setClearColor(0x000000, 0);
  render.outputColorSpace = T.SRGBColorSpace;
  render.toneMapping = T.NoToneMapping;
  render.shadowMap.type = T.PCFShadowMap;

  const escena = new T.Scene();
  const camara = new T.PerspectiveCamera(38, 16 / 9, 0.1, 20);
  // La cámara mira la mesa desde arriba (45°) para que el número de arriba de cada dado se lea bien.
  camara.position.set(0, 2.0, 1.171);
  camara.lookAt(0, 0, -0.829);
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
  const adornos = new T.Group();
  escena.add(cuerpo, sobre, filo, tapete, adornos);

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
    // Los adornos van a los lados del tapete, hasta donde alcanza la pantalla.
    const mitadVisible = 2.6 * Math.tan(T.MathUtils.degToRad(camara.fov / 2)) * camara.aspect;
    const x = Math.min(1.5, Math.max(1.3, mitadVisible - 0.42));
    for (const o of adornos.children) o.position.set(o.userData.lado * x, 0, -0.5);
  }

  function ponerAspecto(a) {
    aspecto = a;
    cuerpo.material.color.set(a.canto);
    for (const [malla, dibujo] of [[sobre, a.sobre], [tapete, null]]) if (malla.material.map) { malla.material.map.dispose(); malla.material.map = null; }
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

  return {
    T, render, escena, camara, ajustar, ponerCalidad, ponerAspecto, aPantalla,
    get calidad() { return calidad; },
    get aspecto() { return aspecto; },
    dibujar() { render.render(escena, camara); },
  };
}
