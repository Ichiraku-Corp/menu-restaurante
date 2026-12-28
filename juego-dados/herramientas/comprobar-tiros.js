// Comprueba miles de tiros de TODOS los dados del juego (los de 20 caras: el normal de cada palo y los especiales del
// jugador; y los cubos que solo lleva la rival: el escudo, el dado dorado y el dado negativo): cada uno debe terminar
// mostrando arriba lo decidido (cada carta, el rayo, el espejo y la cara vacía), apoyado en la mesa (ni hundido ni
// flotando) y en el sitio pedido.
// Prueba las cuatro clases de tiro del juego: desde mi mano a la línea de juego, los dados de la rival que caen en su
// cuadro, el relanzamiento corto del trébol y el dado que se lanza otra vez en su hueco de la mano (dar la vuelta, la
// ficha rosa, la Señorita mochi, la flecha de un dado negativo).
// uso: node comprobar-tiros.js <url de la versión web> [tiros por cada cara = 150]
const { chromium } = require('playwright');
(async () => {
  const [url, porCara = '150'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__juego);
  const r = await page.evaluate(async n => {
    const d = await import('./js/dados.js'), T = await import('./lib/three.ichiraku.min.js'), { MESA } = await import('./js/escena.js');
    const pos = new T.Vector3(), q = new T.Quaternion(), porDado = {};
    let tiros = 0, fallos = 0, hundidos = 0, lejos = 0, cuadros = 0, raros = 0, masBajo = 9;
    const hueco = () => Math.floor(Math.random() * 5) - 2;
    for (const [id, def] of Object.entries(d.TIPOS)) {
      if (/^(yo|su)\d+$/.test(id)) continue;                          // (copias de los de arriba, hechas para una partida)
      const caras = [...new Set(def.resultados.map(c => c.v))];
      porDado[id] = { caras: caras.join(' '), tiros: 0, fallos: 0 };
      for (const cara of caras) for (let i = 0; i < n; i++) {
        const clase = i % 4, lado = -1;
        const hasta = { x: lado * (0.5 + Math.floor(Math.random() * 5) * 0.235) + (Math.random() - 0.5) * 0.02, z: MESA.fila + (Math.random() - 0.5) * 0.06 };
        const giroInicial = d.orientacionFinal(def, caras[Math.floor(Math.random() * caras.length)]);
        const opciones = clase === 0 ? { desde: { x: hueco() * MESA.pasoMano, z: MESA.filaMano }, hasta, valor: cara, alto0: Math.random() < 0.5 ? 0.075 : 0, arco: 0.3, giroInicial }
          : clase === 1 ? { desde: { x: (hasta.x = (Math.floor(Math.random() * 5) - 2) * 0.36 + (Math.random() - 0.5) * 0.15) * 0.3, z: MESA.borde + 0.04 }, hasta: (hasta.z = -0.79 + (Math.random() - 0.5) * 0.1, hasta), valor: cara, alto0: 0.22, arco: 0.12 }      // cae en su casilla del cuadro
          : clase === 2 ? { desde: { x: hasta.x, z: hasta.z + (Math.random() < 0.5 ? 0.2 : -0.17) }, hasta, valor: cara, alto0: 0.3, arco: 0.08, giroInicial }
          : { desde: { x: (hasta.x = hueco() * MESA.pasoMano), z: (hasta.z = MESA.filaMano) + 0.17 }, hasta, valor: cara, alto0: 0.3, arco: 0.06, giroInicial };      // dar la vuelta: se lanza otra vez en su hueco de la mano
        const plan = d.planearTiro(def, opciones);
        for (let t = 0; t <= plan.dur; t += 1 / 60) {
          plan.estado(t, pos, q); cuadros++;
          if (!isFinite(pos.x + pos.y + pos.z + q.x + q.y + q.z + q.w)) raros++;
          const sobreLaMesa = pos.y - d.apoyo(def, q);                 // a qué altura queda su punto más bajo
          if (sobreLaMesa < -1e-4) hundidos++;
          if (sobreLaMesa < masBajo) masBajo = sobreLaMesa;
        }
        plan.estado(plan.dur, pos, q);
        if (d.caraArriba(def, q) !== cara) { fallos++; porDado[id].fallos++; }
        if (Math.hypot(pos.x - hasta.x, pos.z - hasta.z) > 0.002 || Math.abs(pos.y - d.apoyo(def, q)) > 0.002) lejos++;
        tiros++; porDado[id].tiros++;
      }
    }
    return { tiros, cayeron_en_lo_decidido: tiros - fallos, fallos, fuera_de_sitio: lejos, cuadros_revisados: cuadros, cuadros_hundido_en_la_mesa: hundidos, cuadros_con_numeros_rotos: raros, punto_mas_bajo: +masBajo.toFixed(5), por_dado: porDado };
  }, +porCara);
  console.log(JSON.stringify(r, null, 1));
  await browser.close();
  process.exit(r.fallos || r.fuera_de_sitio || r.cuadros_hundido_en_la_mesa || r.cuadros_con_numeros_rotos ? 1 : 0);
})();
