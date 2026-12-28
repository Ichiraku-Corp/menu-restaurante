// Solo horizontal: el juego siempre se dibuja "acostado".
//  - Navegador en horizontal: ocupa toda la pantalla.
//  - Teléfono en vertical (o con el giro de pantalla bloqueado): se dibuja girado 90°,
//    así basta con voltear el teléfono, sin tocar ningún ajuste.
//  - Computadora con una ventana alta: una franja horizontal centrada.
export function crearPantalla(caja) {
  const oyentes = new Set();
  const est = { w: 0, h: 0, girado: false, vw: 0, vh: 0, x0: 0, y0: 0 };
  const tactil = matchMedia('(pointer: coarse)').matches;

  function medir() {
    const vw = window.innerWidth, vh = window.innerHeight;
    let w, h, girado = false, x0 = 0, y0 = 0;
    if (vw >= vh) { w = vw; h = vh; }
    else if (tactil) { w = vh; h = vw; girado = true; }
    else { w = vw; h = Math.round(vw * 9 / 16); y0 = Math.round((vh - h) / 2); }
    Object.assign(est, { w, h, girado, vw, vh, x0, y0 });
    caja.style.width = w + 'px';
    caja.style.height = h + 'px';
    caja.style.transform = girado ? `translateX(${vw}px) rotate(90deg)` : `translate(${x0}px, ${y0}px)`;
    caja.style.setProperty('--u', (h / 100) + 'px');
    caja.style.setProperty('--a', Math.max(0.8, Math.min(1, w / h / 2.05)).toFixed(3));      // en pantallas menos anchas, la hoja de reglas achica la letra para caber
    caja.classList.toggle('girado', girado);
    caja.classList.toggle('estrecho', w / h < 1.65);
    caja.classList.toggle('justo', w / h < 2);      // pantallas menos anchas (16:9 y parecidas): el botón de lanzar escribe corto el combo más largo
    for (const f of oyentes) f(est);
  }

  addEventListener('resize', medir);
  addEventListener('orientationchange', () => setTimeout(medir, 250));
  medir();

  return {
    est,
    alCambiar(f) { oyentes.add(f); f(est); },
    // De un toque en la ventana a un punto dentro del juego (ya "desgirado").
    aLocal(cx, cy) { return est.girado ? { x: cy, y: est.vw - cx } : { x: cx - est.x0, y: cy - est.y0 }; },
  };
}
