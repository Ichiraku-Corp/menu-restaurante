// La mesa en 3D: cámara, luces, la barra y el tapete donde caen los dados.
// La rival NO se dibuja aquí: va en una capa aparte, detrás de este lienzo transparente,
// y el borde lejano de la mesa la tapa de la cintura para abajo.
import * as T from '../lib/three.ichiraku.min.js';

export const MESA = {
  borde: -0.9,                                  // borde lejano de la mesa (donde se sienta la rival)
  tapete: { x: 1.05, z0: -0.80, z1: -0.03 },    // zona donde caen los dados
  filaMia: -0.21, filaRival: -0.58,             // dónde quedan los dados de cada quien
};

const COLOR = { noche: '#1B2D6B', rosa: '#EA5BA6', celeste: '#2FB2E8', oro: '#FFC928', crema: '#FAF6F0' };

// Tres niveles de calidad. El juego baja solo de nivel si el teléfono no llega a moverlo con soltura.
export const CALIDADES = [
  { nombre: 'calidad alta', dpr: 2, sombras: 1024 },
  { nombre: 'calidad media', dpr: 1.5, sombras: 512 },
  { nombre: 'modo liviano', dpr: 1, sombras: 0 },
];

export function texturaTapete(nombreRival) {
  const W = 1024, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), r = 46;
  g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, r); g.fillStyle = COLOR.noche; g.fill();
  g.save(); g.clip();
  g.fillStyle = 'rgba(255,255,255,.07)';                         // los puntitos de la marca
  for (let y = 22; y < H; y += 30) for (let x = 22 + ((y / 30) % 2) * 15; x < W; x += 30) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
  g.restore();
  g.lineWidth = 7; g.strokeStyle = COLOR.oro;
  g.beginPath(); g.roundRect(22, 22, W - 44, H - 44, r - 14); g.stroke();
  g.setLineDash([18, 16]); g.lineWidth = 4; g.strokeStyle = 'rgba(47,178,232,.75)';   // la raya que separa los dos lados
  g.beginPath(); g.moveTo(60, H * 0.47); g.lineTo(W - 60, H * 0.47); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(255,255,255,.2)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 54px Poppins, sans-serif';
  g.fillText(nombreRival.toUpperCase(), W / 2, H * 0.17);
  g.fillText('TÚ', W / 2, H * 0.84);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
  return t;
}

export function crearEscena(lienzo, { nombreRival = 'Imo' } = {}) {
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
  escena.add(new T.HemisphereLight(0xffffff, 0x6f7cba, 1.05));
  const sol = new T.DirectionalLight(0xfff4e0, 2.5);
  sol.position.set(-0.55, 4.0, -1.0);
  sol.target.position.set(0, 0, -0.3);
  sol.shadow.camera.left = -1.8; sol.shadow.camera.right = 1.8;
  sol.shadow.camera.top = 1.4; sol.shadow.camera.bottom = -1.4;
  sol.shadow.camera.near = 0.5; sol.shadow.camera.far = 8;
  sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.01; sol.shadow.radius = 3;
  escena.add(sol, sol.target);

  // La barra: una tabla larga color crema que llega hasta debajo del jugador.
  const barra = new T.Mesh(new T.BoxGeometry(7, 0.12, 2.2), new T.MeshLambertMaterial({ color: COLOR.crema }));
  barra.position.set(0, -0.06, MESA.borde + 1.1);
  barra.receiveShadow = true;
  // Un filo rosa en el borde lejano, para separar la mesa de la rival.
  const filo = new T.Mesh(new T.BoxGeometry(7, 0.035, 0.07), new T.MeshLambertMaterial({ color: COLOR.rosa }));
  filo.position.set(0, 0.0175, MESA.borde + 0.035);
  // El tapete azul donde caen los dados.
  const tp = MESA.tapete;
  const tapete = new T.Mesh(
    new T.PlaneGeometry(tp.x * 2, tp.z1 - tp.z0),
    new T.MeshLambertMaterial({ map: texturaTapete(nombreRival), transparent: true, depthWrite: false })
  );
  tapete.rotation.x = -Math.PI / 2;
  tapete.position.set(0, 0.002, (tp.z0 + tp.z1) / 2);
  tapete.receiveShadow = true;
  tapete.renderOrder = -1;
  escena.add(barra, filo, tapete);

  let calidad = CALIDADES[0];
  const tam = { w: 1, h: 1 };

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
    escena.traverse(o => { if (o.material) o.material.needsUpdate = true; });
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
  }

  const v = new T.Vector3();
  // De un punto de la mesa a un punto de la pantalla del juego (en píxeles).
  function aPantalla(x, y, z) {
    v.set(x, y, z).project(camara);
    return { x: (v.x * 0.5 + 0.5) * tam.w, y: (-v.y * 0.5 + 0.5) * tam.h };
  }

  return {
    T, render, escena, camara, ajustar, ponerCalidad, aPantalla,
    get calidad() { return calidad; },
    dibujar() { render.render(escena, camara); },
  };
}
