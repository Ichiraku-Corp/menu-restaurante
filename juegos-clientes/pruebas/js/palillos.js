// PRUEBA 4 · «Palillos» (con Shibu de árbitro): reflejos para dos en un mismo teléfono, o uno solo contra Shibu.
// Cae una gyoza en el plato: el primero que toca su lado se la lleva. Quien toca antes de tiempo, o cae en la trampa
// de la ronda, le regala el punto al otro. Gana quien llegue a 5.
import { h, icono, uno, azar, sonar, saltar, VEL } from './sala.js';

export const PALILLOS = {
  meta: 5,
  // Las reglas de ronda: qué se dice, qué pieza es la buena y cuál es la trampa
  reglas: {
    normal: { dice: '¡Agarra la gyoza!', buena: 'gyoza', trampa: null },
    dorada: { dice: '¡Solo la DORADA!', buena: 'gyoza-oro', trampa: 'gyoza' },
    wasabi: { dice: '¡La verde NO: es wasabi!', buena: 'gyoza', trampa: 'gyoza-verde' },
    amago: { dice: 'Ojo, que amago…', buena: 'gyoza', trampa: 'amago' },
  },
  bolsa: ['normal', 'dorada', 'dorada', 'wasabi', 'wasabi', 'amago', 'amago'],     // de aquí sale la regla desde la ronda 3
  anuncio: 1500, antes: [1000, 3200], trampaDura: 720, entreTrampas: [800, 1800], nadie: 2600,
  // Shibu, cuando juega: cuánto tarda en reaccionar (se apura si va perdiendo) y cuántas veces cae en la trampa
  shibu: { base: 520, porVentaja: 45, minimo: 330, maximo: 620, vaiven: 110, cae: 0.14 },
};
const otro = lado => (lado === 'a' ? 'b' : 'a');

export const palillos = {
  id: 'palillos', nombre: 'Palillos', anfitrion: 'Con Shibu · para dos', color: '#2FB2E8', tipo: 'Reflejos', dura: '1 min',
  retrato: { src: 'arte/shibu/pequeno-04-senalando.webp', estilo: 'height:140px;left:36px;top:6px', fondo: '#dff3fc' },
  salirEn: 'left:405px;top:356px;right:auto',
  pasos: [
    'Cada quien pone un dedo en su lado: <b>azul</b> a la izquierda y <b>rosa</b> a la derecha.',
    'Cuando caiga la gyoza en el plato, <b>toca tu lado</b>. El primero se lleva el punto.',
    'Si tocas antes de tiempo, o caes en la <b>trampa de la ronda</b>, el punto es para el otro. Gana quien llegue a <b>5</b>.',
  ],
  botones: [{ texto: 'Dos jugadores', valor: 'dos' }, { texto: 'Solo contra Shibu', valor: 'solo', clase: 'celeste' }],
  jugar(raiz, vida, modo) {
    return new Promise(terminar => {
      const solo = modo === 'solo';
      const st = { modo, ronda: 0, a: 0, b: 0, fase: 'anuncia', regla: 'normal', t0: 0, historia: [] };
      const NOMBRE = solo ? { a: 'TÚ', b: 'SHIBU' } : { a: 'AZUL', b: 'ROSA' };
      // Lo que dice Shibu al dar el punto, según quién juega
      const FRASE = solo ? {
        gana: { a: '¡Punto para ti!', b: '¡Punto para Shibu!' },
        antes: { a: '¡Te adelantaste! Punto para Shibu.', b: '¡Shibu se adelantó! Punto para ti.' },
        trampa: { a: '¡Esa no era! Punto para Shibu.', b: '¡Shibu cayó en la trampa! Punto para ti.' },
      } : {
        gana: { a: '¡Punto azul!', b: '¡Punto rosa!' },
        antes: { a: '¡Azul se adelantó! Punto rosa.', b: '¡Rosa se adelantó! Punto azul.' },
        trampa: { a: '¡Esa no era, azul! Punto rosa.', b: '¡Esa no era, rosa! Punto azul.' },
      };

      // --- la pantalla
      raiz.className = 'mesa palillos' + (solo ? ' solo' : ' dos');
      const zona = {
        a: h('button', { class: 'zona a', type: 'button', id: 'zonaA', style: 'left:0', 'aria-label': 'Lado azul', onpointerdown: e => { e.preventDefault(); toque('a'); } }, h('i', { style: 'left:20px', html: icono('mano', 'mano') })),
        b: h('button', { class: 'zona b', type: 'button', id: 'zonaB', style: 'left:594px', 'aria-label': 'Lado rosa', disabled: solo, onpointerdown: e => { e.preventDefault(); if (!solo) toque('b'); } },
          h('i', { style: 'left:74px', html: solo ? '<img src="arte/shibu/pequeno-01-clasico.webp" alt="" draggable="false">' : icono('mano', 'mano') })),
      };
      const tanto = { a: h('div', { class: 'pildora blanca tanto a' }), b: h('div', { class: 'pildora blanca tanto b' }) };
      const arbitro = h('img', { class: 'arbitro', alt: '', draggable: 'false', style: 'left:262px;top:6px;height:112px' });
      const globo = h('div', { class: 'globo', style: 'left:330px;top:10px;max-width:250px;font-size:15px' });
      const pieza = h('div', { class: 'pieza', style: 'left:366px;top:174px', hidden: true });
      const brillo = h('div', { class: 'brillo', style: 'left:352px;top:136px', hidden: true });
      const amago = h('div', { class: 'amago', style: 'left:322px;top:176px', hidden: true, texto: '¡YA… casi!' });
      const rondaP = h('div', { class: 'pildora blanca borde ronda', style: 'left:322px;top:326px' });
      const reglaLado = solo ? [] : [h('div', { class: 'regla-lado a' }), h('div', { class: 'regla-lado b' })];
      raiz.replaceChildren(
        h('div', { class: 'puntos' }), zona.a, zona.b, tanto.a, tanto.b,
        h('div', { class: 'sombra', style: 'left:312px;top:112px;width:226px;height:226px;opacity:.6' }),
        h('div', { class: 'plato', style: 'left:308px;top:92px;width:228px;height:228px' }),
        brillo, pieza, amago, arbitro, globo, rondaP, ...reglaLado);

      const pose = p => { arbitro.src = `arte/shibu/${p}.webp`; };
      function pintarTantos() {
        for (const l of ['a', 'b']) tanto[l].innerHTML = `${NOMBRE[l]} <span class="si">${'●'.repeat(st[l])}</span><span class="no">${'●'.repeat(Math.max(0, PALILLOS.meta - st[l]))}</span>`;
        rondaP.textContent = `Ronda ${Math.max(1, st.ronda)} · gana quien llegue a ${PALILLOS.meta}`;
      }
      function quitarPieza() { pieza.hidden = true; brillo.hidden = true; amago.hidden = true; }
      function ponerPieza(cual) {
        quitarPieza();
        if (cual === 'amago') { amago.hidden = false; amago.classList.remove('late'); void amago.offsetWidth; return; }
        pieza.innerHTML = icono(cual, 'dib'); pieza.hidden = false; pieza.style.animation = 'none'; void pieza.offsetWidth; pieza.style.animation = '';
        brillo.hidden = cual !== 'gyoza-oro';
      }
      const entre = ([a, b]) => a + azar(b - a);

      // --- una ronda
      async function ronda() {
        const yo = ++st.ronda;
        st.regla = yo <= 2 ? 'normal' : uno(PALILLOS.bolsa);
        const R = PALILLOS.reglas[st.regla], sigue = fase => st.ronda === yo && st.fase === fase;
        st.fase = 'anuncia'; quitarPieza(); pintarTantos();
        pose('pequeno-04-senalando'); globo.textContent = R.dice; sonar('toque');
        for (const e of reglaLado) e.innerHTML = `<b class="si">SÍ</b>${icono(R.buena, 'dib')}` + (R.trampa ? `<b class="no">NO</b>${R.trampa === 'amago' ? '<i>¡YA…!</i>' : icono(R.trampa, 'dib')}` : '');
        for (const l of ['a', 'b']) zona[l].classList.remove('gano', 'falta');
        await vida.espera(PALILLOS.anuncio);
        if (!sigue('anuncia')) return;
        st.fase = 'espera'; pose('pequeno-01-clasico');
        // las trampas de la ronda: una o dos veces, antes de la buena
        for (let k = R.trampa ? 1 + azar(2) : 0; k > 0; k--) {
          await vida.espera(entre(PALILLOS.entreTrampas));
          if (!sigue('espera')) return;
          st.fase = 'trampa'; ponerPieza(R.trampa); sonar('cae');
          if (solo && Math.random() < PALILLOS.shibu.cae) vida.luego(260 + azar(260), () => { if (sigue('trampa')) toque('b'); });
          await vida.espera(PALILLOS.trampaDura);
          if (!sigue('trampa')) return;
          quitarPieza(); st.fase = 'espera';
        }
        await vida.espera(entre(PALILLOS.antes));
        if (!sigue('espera')) return;
        st.fase = 'ya'; st.t0 = performance.now(); ponerPieza(R.buena); sonar('cae');
        if (solo) {
          const S = PALILLOS.shibu, centro = Math.max(S.minimo, Math.min(S.maximo, S.base - S.porVentaja * (st.a - st.b)));
          vida.luego(centro - S.vaiven + azar(2 * S.vaiven), () => { if (sigue('ya')) toque('b'); });
        }
        vida.luego(PALILLOS.nadie, () => {
          if (!sigue('ya')) return;
          st.fase = 'pausa'; quitarPieza(); pose('serio-03-alto'); globo.textContent = '¡Nadie! Se enfrió.'; sonar('mal');
          st.historia.push({ ronda: yo, regla: st.regla, gana: null, motivo: 'nadie' });
          vida.luego(1300, ronda);
        });
      }
      // Alguien tocó su lado
      function toque(lado) {
        if (st.fase === 'ya') return punto(lado, lado, 'gana', (performance.now() - st.t0) * VEL);
        if (st.fase === 'espera' || st.fase === 'trampa') return punto(otro(lado), lado, st.fase === 'trampa' ? 'trampa' : 'antes', null);
        if (st.fase === 'anuncia') { zona[lado].classList.add('toco'); setTimeout(() => zona[lado].classList.remove('toco'), 120); }
      }
      function punto(gana, quien, motivo, ms) {
        st.fase = 'pausa'; st[gana]++;
        st.historia.push({ ronda: st.ronda, regla: st.regla, gana, quien, motivo, ms });
        zona[gana].classList.add('gano'); if (motivo !== 'gana') zona[quien].classList.add('falta');
        const x = gana === 'a' ? 96 : 690;
        saltar(raiz, '+1', x, 150, 'bien');
        if (motivo === 'gana') {
          sonar('bien'); pose('pequeno-06-pulgar-arriba'); quitarPieza();
          globo.textContent = `${FRASE.gana[gana]} ${(ms / 1000).toFixed(2).replace('.', ',')} s`;
        } else {
          sonar('mal'); pose(motivo === 'trampa' ? 'rabieta-05-argh' : 'serio-03-alto');
          globo.textContent = FRASE[motivo][quien];
        }
        pintarTantos();
        if (st[gana] >= PALILLOS.meta) return vida.luego(1500, () => fin(gana));
        vida.luego(1700, ronda);
      }
      function fin(gana) {
        st.fase = 'fin'; pose('pequeno-10-gafas-riendo');
        const buenos = st.historia.filter(x => x.motivo === 'gana' && x.ms != null), mejor = buenos.length ? Math.min(...buenos.map(x => x.ms)) : null;
        const trampas = st.historia.filter(x => x.motivo === 'trampa' || x.motivo === 'antes').length;
        terminar({
          titulo: solo ? (gana === 'a' ? '¡Le ganaste a Shibu!' : 'Ganó Shibu') : `¡Gana el lado ${gana === 'a' ? 'azul' : 'rosa'}!`,
          texto: solo ? (gana === 'a' ? 'Shibu pide la revancha.' : 'Shibu se apura cuando va perdiendo. ¿Revancha?') : 'El que perdió pide la revancha.',
          cifras: [[st.a, solo ? 'tú' : 'azul'], [st.b, solo ? 'Shibu' : 'rosa'], [mejor == null ? '—' : (mejor / 1000).toFixed(2).replace('.', ',') + ' s', 'mejor reflejo'], [trampas, 'toques en falso']],
          gana: solo ? gana === 'a' : true,
        });
      }

      window.__palillos = { st, toque };
      pintarTantos(); pose('pequeno-01-clasico'); globo.textContent = solo ? 'Tú, a la izquierda. Yo también juego.' : 'Un dedo en cada lado…';
      vida.luego(1300, ronda);
    });
  },
};
