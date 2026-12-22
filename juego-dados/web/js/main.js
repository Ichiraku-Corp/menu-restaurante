// Mesa de dados 3D · prueba técnica.
// Un choque de prueba: tú lanzas, Imo responde, gana el total más alto.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { D6, geometriaDado, texturaDado, planearTiro, caraArriba } from './dados.js';
import { IMO, crearRival } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { decidirChoque } from './servidor-de-prueba.js';

const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
const lista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : String(a[0]);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const VIDA_MIA = 20, POR_RONDA = [[2, 2], [3, 2], [1, 3]];

async function arrancar() {
  const pantalla = crearPantalla($('juego'));
  if (!puedeDibujar3D()) { $('sin3d').hidden = false; return; }
  await Promise.race([document.fonts.load('900 80px Poppins'), espera(1500)]).catch(() => {});

  const mundo = crearEscena($('lienzo'), $('fondo'), { nombreRival: IMO.nombre });
  const T = mundo.T;
  const rival = crearRival(IMO, { capa: $('capaRival'), img: $('rivalImg'), globo: $('globo'), emote: $('emote'), gota: $('gota') });

  // --- los dados: 3 míos (blancos) y 3 de Imo (amarillos) ---
  const geo = geometriaDado(D6);
  const materiales = { yo: new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0 }), rival: new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0 }) };
  const hacerDados = mat => [0, 1, 2].map(() => { const m = new T.Mesh(geo, mat); m.castShadow = true; m.visible = false; mundo.escena.add(m); return m; });
  const dados = { yo: hacerDados(materiales.yo), rival: hacerDados(materiales.rival) };

  // --- el aspecto de la mesa: se elige con el botón o con #ramen, #cafe o #arcade al final de la dirección ---
  let iAspecto = Math.max(0, ORDEN_ASPECTOS.indexOf(location.hash.slice(1)));
  function ponerAspecto() {
    const a = ASPECTOS[ORDEN_ASPECTOS[iAspecto]];
    mundo.ponerAspecto(a);
    for (const [lado, d] of [['yo', a.dado], ['rival', a.dadoRival]]) {
      if (materiales[lado].map) materiales[lado].map.dispose();
      materiales[lado].map = texturaDado(D6, d.cuerpo, d.tinta); materiales[lado].needsUpdate = true;
    }
    $('aspecto').textContent = `Aspecto: ${a.nombre}`;
    $('juego').dataset.aspecto = ORDEN_ASPECTOS[iAspecto];
  }
  $('aspecto').addEventListener('click', () => { iAspecto = (iAspecto + 1) % ORDEN_ASPECTOS.length; ponerAspecto(); });
  const tiros = [];            // dados que se están moviendo ahora

  // --- calidad: empieza alta y baja sola si el teléfono va justo ---
  const pedida = new URLSearchParams(location.search).get('calidad');
  let nivel = 0, automatica = true;
  try { const g = localStorage.getItem('mesa3d-calidad'); if (g !== null) { nivel = +g; automatica = false; } } catch (e) {}
  if (pedida !== null) { nivel = +pedida; automatica = false; }
  nivel = Math.max(0, Math.min(CALIDADES.length - 1, nivel | 0));
  mundo.ponerCalidad(CALIDADES[nivel]);

  const marcas = { totalYo: null, totalRival: null };
  function colocar() {
    const e = pantalla.est;
    mundo.ajustar(e.w, e.h);
    rival.colocar(mundo.aPantalla(0, 0.035, MESA.borde).y, e.h);
    for (const [id, p] of Object.entries(marcas)) if (p) { const s = mundo.aPantalla(p.x, p.y, p.z); $(id).style.left = s.x + 'px'; $(id).style.top = s.y + 'px'; }
  }
  pantalla.alCambiar(colocar);
  ponerAspecto();
  if (pantalla.est.girado) { $('gira').hidden = false; setTimeout(() => { $('gira').hidden = true; }, 2800); }

  // --- el tiro: los números llegan decididos y aquí solo se animan ---
  function lanzar(lado, valores) {
    const mios = lado === 'yo', n = valores.length, paso = 0.37;
    const fila = mios ? MESA.filaMia : MESA.filaRival, x0 = (mios ? -0.12 : 0.12) - (n - 1) * paso / 2;
    const ahora = performance.now();
    const promesas = valores.map((valor, i) => {
      const k = mios ? i : n - 1 - i;
      const hasta = { x: x0 + k * paso + (Math.random() - 0.5) * 0.07, z: fila + (Math.random() - 0.5) * 0.09 };
      const desde = mios ? { x: 0.8 + i * 0.13, z: 0.44 + i * 0.04 } : { x: -0.75 - i * 0.13, z: -1.02 };
      const plan = planearTiro(D6, { desde, hasta, valor, alto0: mios ? 0.3 : 0.32 });
      const malla = dados[lado][i];
      return new Promise(fin => tiros.push({ malla, plan, t0: ahora + i * 70, fin, hasta }));
    });
    return Promise.all(promesas).then(() => {
      const usados = dados[lado].slice(0, n);
      const maxX = Math.max(...usados.map(m => m.position.x));
      return { cayeron: usados.map(m => caraArriba(D6, m.quaternion)), marca: { x: maxX + 0.33, y: 0.02, z: fila } };
    });
  }
  function recogerDados() {
    for (const m of [...dados.yo, ...dados.rival]) if (m.visible) tiros.push({ malla: m, encoge: true, t0: performance.now() });
  }

  // --- el bucle: mueve los dados, dibuja y cuenta los cuadros por segundo ---
  let cuadros = 0, tCuenta = performance.now(), tPrevio = 0, lentos = 0, medidos = 0, tInicio = 0, primero = true;
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    for (let i = tiros.length - 1; i >= 0; i--) {
      const o = tiros[i], t = (ahora - o.t0) / 1000;
      if (t < 0) continue;
      if (o.encoge) {
        const s = Math.max(0, 1 - t / 0.22);
        o.malla.scale.setScalar(s);
        if (s === 0) { o.malla.visible = false; tiros.splice(i, 1); }
        continue;
      }
      o.malla.visible = true;
      o.malla.scale.setScalar(Math.min(1, 0.4 + t / 0.12));
      o.plan.estado(Math.min(t, o.plan.dur), o.malla.position, o.malla.quaternion);
      if (t >= o.plan.dur) { tiros.splice(i, 1); o.fin(); }
    }
    mundo.dibujar();
    if (primero) { primero = false; tInicio = ahora; rival.listo.then(() => { window.__listo = performance.now(); }); }

    cuadros++;
    const dt = ahora - tPrevio; tPrevio = ahora;
    if (automatica && ahora - tInicio > 1200 && dt < 250) {       // ¿va justo? entonces baja un nivel de calidad
      medidos++; if (dt > 24) lentos++;
      if (medidos >= 90) {
        if (lentos > 45 && nivel < CALIDADES.length - 1) { nivel++; mundo.ponerCalidad(CALIDADES[nivel]); }
        medidos = lentos = 0;
      }
    }
    if (ahora - tCuenta >= 500) {
      const cps = Math.round(cuadros * 1000 / (ahora - tCuenta));
      window.__cps = cps;
      $('fps').textContent = `${cps} cuadros/s · ${CALIDADES[nivel].nombre}${automatica ? '' : ' (fijo)'}`;
      cuadros = 0; tCuenta = ahora;
    }
  }
  $('fps').addEventListener('click', () => {
    nivel = (nivel + 1) % CALIDADES.length; automatica = false;
    mundo.ponerCalidad(CALIDADES[nivel]);
    try { localStorage.setItem('mesa3d-calidad', String(nivel)); } catch (e) {}
  });

  // --- el primer minuto: en la primera partida Imo explica el juego, una idea por choque ---
  const GUIA = {
    1: 'Tutorial activado: gana quien saque el número más alto. Toca «Lanzar».',
    2: 'Ahora lanzas 3 dados: se suman todos.',
    3: 'Con 1 solo dado es más difícil. Quien llegue a 0 de vida, pierde.',
  };
  let conGuia = true;
  const senalar = si => { $('dedo').hidden = !(si && conGuia && st.ronda <= 2); };

  // Solo para sacar capturas: ?tiro=64-31 fija el primer choque (yo 6 y 4, Imo 3 y 1) y ?limpio=1 esconde los datos de la prueba.
  const consulta = new URLSearchParams(location.search);
  const tiroFijo = /^[1-6]{2}-[1-6]{2}$/.test(consulta.get('tiro') || '') ? (([a, b]) => ({ mios: [...a].map(Number), rival: [...b].map(Number) }))(consulta.get('tiro').split('-')) : null;
  $('juego').classList.toggle('limpio', consulta.has('limpio'));

  // --- el choque de prueba ---
  const st = { ronda: 0, vidaYo: VIDA_MIA, vidaRival: IMO.vida, decision: null, fase: 'espera' };
  function pintarVidas() {
    $('vidaRival').style.width = Math.max(0, 100 * st.vidaRival / IMO.vida) + '%';
    $('vidaRivalNum').textContent = `${Math.max(0, st.vidaRival)} / ${IMO.vida}`;
    $('vidaYo').style.width = Math.max(0, 100 * st.vidaYo / VIDA_MIA) + '%';
    $('vidaYoNum').textContent = `${Math.max(0, st.vidaYo)} / ${VIDA_MIA}`;
  }
  function mostrarTotal(id, total, marca) {
    marcas[id] = marca; const el = $(id);
    el.textContent = total; el.hidden = false; el.classList.remove('entra'); void el.offsetWidth; el.classList.add('entra');
    colocar();
  }
  function cartel(texto, clase) {
    const el = $('choque');
    el.textContent = texto; el.className = 'choque ' + (clase || ''); el.hidden = false;
    void el.offsetWidth; el.classList.add('entra');
  }
  function flotar(texto, donde) {
    const el = document.createElement('div');
    el.className = 'dano ' + donde; el.textContent = texto;
    $('ui').appendChild(el); setTimeout(() => el.remove(), 1300);
  }

  function nuevaRonda() {
    st.ronda++; st.fase = 'espera';
    const [nMios, nRival] = POR_RONDA[(st.ronda - 1) % POR_RONDA.length];
    st.decision = decidirChoque(nMios, nRival);                    // ← decidido ANTES de lanzar
    if (tiroFijo && st.ronda === 1) st.decision = tiroFijo;
    recogerDados();
    for (const id of ['totalYo', 'totalRival', 'choque']) $(id).hidden = true;
    $('ronda').textContent = `Choque ${st.ronda}`;
    $('decidido').innerHTML = `Ya decidido: <b>${lista(st.decision.mios)}</b>`;
    $('decidido').classList.remove('ok');
    $('lanzar').textContent = `Lanzar ${plural(nMios, 'dado', 'dados')}`;
    $('lanzar').disabled = false;
    const consejo = conGuia && GUIA[st.ronda];
    rival.reaccion(st.ronda === 1 ? 'inicio' : 'espera', consejo ? 0 : 3200, consejo);
    senalar(true);
  }

  async function jugar() {
    if (st.fase !== 'espera') return;
    st.fase = 'jugando'; $('lanzar').disabled = true; senalar(false);
    const d = st.decision, enGuia = conGuia && st.ronda <= 3;
    const mio = await lanzar('yo', d.mios);
    const totalYo = d.mios.reduce((a, b) => a + b, 0);
    mostrarTotal('totalYo', totalYo, mio.marca);
    const igual = mio.cayeron.join() === d.mios.join();
    $('decidido').innerHTML = `Ya decidido: <b>${lista(d.mios)}</b> · ${igual ? 'cayó igual ✓' : 'no coincidió ✗'}`;
    $('decidido').classList.toggle('ok', igual);
    await espera(350);
    rival.reaccion('piensa', 1500, enGuia ? `Sacaste ${totalYo}. A ver si lo supero…` : ''); await espera(enGuia ? 1500 : 1000);
    rival.reaccion('tira', 1400);
    const suyo = await lanzar('rival', d.rival);
    const totalRival = d.rival.reduce((a, b) => a + b, 0);
    mostrarTotal('totalRival', totalRival, suyo.marca);
    await espera(450);

    const dif = totalYo - totalRival;
    const latir = id => { const el = $(id); el.classList.remove('late'); void el.offsetWidth; el.classList.add('late'); };
    if (dif === 0) { cartel(`Empate: ${totalYo} a ${totalRival}`, 'empate'); rival.reaccion('empate_choque', 3200, enGuia ? 'Empate: nadie pierde vida.' : ''); }
    else if (dif > 0) {
      st.vidaRival -= dif; cartel(`¡Ganaste el choque! ${totalYo} a ${totalRival}`, 'gano');
      flotar('−' + dif, 'en-rival');
      latir('placaRival');
      rival.reaccion(st.vidaRival <= 0 ? 'pierde' : st.vidaRival <= IMO.vida * 0.35 ? 'vida_baja' : 'pierde_choque', enGuia ? 4200 : 3200,
        enGuia && st.vidaRival > 0 ? `Tu ${totalYo} le gana a mi ${totalRival}: me bajas ${dif} de vida.` : '');
    } else {
      st.vidaYo += dif; cartel(`Gana ${IMO.nombre}: ${totalRival} a ${totalYo}`, 'pierdo');
      flotar('−' + (-dif), 'en-mi');
      latir('placaYo');
      rival.reaccion(st.vidaYo <= 0 ? 'gana' : 'gana_choque', enGuia ? 4200 : 3200,
        enGuia && st.vidaYo > 0 ? `Mi ${totalRival} le gana a tu ${totalYo}: te bajo ${-dif} de vida.` : '');
    }
    pintarVidas();
    await espera(900);
    if (st.vidaYo <= 0 || st.vidaRival <= 0) {
      st.fase = 'fin';
      $('finTitulo').textContent = st.vidaRival <= 0 ? '¡Ganaste!' : 'Perdiste';
      $('finTexto').textContent = st.vidaRival <= 0 ? `Dejaste a ${IMO.nombre} sin vida en ${plural(st.ronda, 'choque', 'choques')}.` : `${IMO.nombre} te dejó sin vida en ${plural(st.ronda, 'choque', 'choques')}.`;
      $('fin').hidden = false;
    } else {
      st.fase = 'siguiente'; $('lanzar').textContent = 'Siguiente choque'; $('lanzar').disabled = false; senalar(true);
    }
  }
  $('lanzar').addEventListener('click', () => { if (st.fase === 'siguiente') nuevaRonda(); else jugar(); });
  $('otraVez').addEventListener('click', () => {
    $('fin').hidden = true; conGuia = false; st.ronda = 0; st.vidaYo = VIDA_MIA; st.vidaRival = IMO.vida; pintarVidas(); nuevaRonda();
  });

  pintarVidas();
  await rival.listo;
  requestAnimationFrame(cuadro);
  nuevaRonda();
  // Para las pruebas automáticas: dejar un dado quieto en un instante exacto de su tiro.
  const posar = (lado, i, opciones, t) => {
    const m = dados[lado][i], plan = planearTiro(D6, opciones);
    m.visible = true; m.scale.setScalar(1);
    plan.estado(Math.min(t, plan.dur), m.position, m.quaternion);
    return { dur: plan.dur, y: m.position.y, arriba: caraArriba(D6, m.quaternion) };
  };
  window.__juego = { st, jugar, nuevaRonda, mundo, dados, posar };
}

arrancar();
