// PRUEBA 1 · «¿Pica o no pica?» (con Imo, en la sala de juegos): la pantalla. Las reglas están en pica-reglas.js.
// Imo ofrece una gyoza y dice si pica. Yo le miro la cara y decido: me la como, o se la paso.
import { h, icono, uno, sonar, saltar } from './sala.js';
import { PICA, etapasDe, nuevoPlato, loQueDice, segundaMirada, resolver, resultado } from './pica-reglas.js';

// Dónde va cada dibujo de Imo dentro de su lienzo de 1920 × 1080 (la mesa, en y = 623): [x, y, ancho, alto]
const IMO = {
  base: [662, 4, 705, 736], feliz: [662, 4, 705, 736], 'ojos-cerrados': [662, 4, 705, 736], apenada: [662, 4, 705, 736],
  pensando: [708, 7, 703, 733], victoria: [568, 4, 796, 736],
};
// Aquí Imo va un poco más grande que en el juego de dados, para que se le vea bien la cara: su mesa queda en y = 271
const ESCALA = 0.448, MESA = 271, CENTRO = 422;
const cajaDe = pose => { const [x, y, w, a] = IMO[pose]; return { left: CENTRO + (x - 960) * ESCALA, top: MESA - 623 * ESCALA + y * ESCALA, width: w * ESCALA, height: a * ESCALA }; };

// Lo que dice al ofrecer: «seca» (lo dice sin más) o «jura» (jura de más: cuando miente lo hace más veces)
const FRASES = {
  no: { seca: ['Esta no pica.', 'No pica.', 'Tranquilo: no pica.'], jura: ['No pica. Palabra de gamer.', 'Te lo juro: no pica.', 'Cero picante. Confía en mí.'] },
  pica: { seca: ['Esta pica.', 'Pica. Mucho.', 'Cuidado: pica.'], jura: ['Pica, pica. Créeme.', 'Te lo juro: esta pica.', 'Confía en mí: pica.'] },
};

let dificultad = 1;      // sube al ganar: la siguiente partida, Imo miente más y se le nota menos

export const pica = {
  id: 'pica', nombre: '¿Pica o no pica?', anfitrion: 'Con Imo · sala de juegos', color: '#F5BE14', tipo: 'Leer la cara', dura: '2 min',
  retrato: { src: 'arte/imo/base.webp', estilo: 'width:262px;left:-55px;top:-6px' },
  pasos: [
    'Imo te ofrece una gyoza y dice <b>«pica»</b> o <b>«no pica»</b>. A veces miente.',
    'Mírale la cara y decide: <b>te la comes</b> o <b>se la pasas</b>. Buena para ti: +1. Le pasas una que pica: +2.',
    'Si fallas, <b>+2 para Imo</b>. Cada plato trae 5 gyozas y <b>2 pican</b>. Gana quien tenga más puntos tras 3 platos.',
  ],
  jugar(raiz, vida) {
    return new Promise(terminar => {
      const etapas = etapasDe(dificultad);
      const st = { n: 0, i: 0, plato: nuevoPlato(), d: null, yo: 0, imo: 0, fase: 'entra', puedePreguntar: true, pista: false, pose: '', historia: [], dificultad };

      // --- la pantalla
      raiz.className = 'mesa pica';
      const img = h('img', { alt: '', draggable: 'false' });
      const globo = h('div', { class: 'globo', style: 'left:598px;top:44px;max-width:232px', hidden: true });
      const veredicto = h('div', { class: 'pildora', style: 'left:598px;top:136px', hidden: true });
      const marcador = h('div', { class: 'placa', style: 'left:12px;top:10px;min-width:176px' });
      const notas = h('div', { class: 'fila', style: 'left:12px;top:60px' });
      const aviso = h('div', { class: 'pildora blanca borde', style: 'left:268px;top:8px', hidden: true });
      const bComer = h('button', { class: 'boton', id: 'picaComer', type: 'button', style: 'left:14px;top:300px;width:232px;height:76px', html: 'Me la como<small>si es buena: +1</small>', onclick: () => elegir('comer') });
      const bPasar = h('button', { class: 'boton celeste', id: 'picaPasar', type: 'button', style: 'left:598px;top:300px;width:232px;height:76px', html: 'Para ti, Imo<small>si pica, se quema ella: +2</small>', onclick: () => elegir('pasar') });
      const bSegura = h('button', { class: 'boton oro chico', id: 'picaSegura', type: 'button', style: 'left:356px;top:354px;width:132px;height:30px', html: '¿Segura?', onclick: preguntar });
      raiz.replaceChildren(
        h('div', { class: 'detras', style: `height:${MESA}px` }, img),
        h('div', { class: 'tablero' }),
        marcador, notas, globo, veredicto, aviso,
        h('div', { class: 'sombra', style: 'left:268px;top:330px;width:308px;height:30px' }),
        h('div', { class: 'plato', style: 'left:258px;top:288px;width:328px;height:60px' }),
        bComer, bPasar, bSegura);
      let gyozas = [];
      const xDe = k => CENTRO + (k - 2) * 58;

      function pintar() {
        marcador.innerHTML = `<div class="tanteo"><span>TÚ <b id="picaYo">${st.yo}</b></span><span>IMO <b id="picaImo">${st.imo}</b></span></div><div class="mini">Si fallas: +2 para Imo</div>`;
        const quedan = st.plato.slice(st.i).filter(Boolean).length;
        notas.innerHTML = `<span class="pildora rosa">Plato ${st.n + 1} de ${PICA.platos}</span><span class="pildora oro">Quedan ${icono('chile')} ${quedan}</span>` + (dificultad > 1 ? `<span class="pildora blanca">Nivel ${dificultad}</span>` : '');
      }
      function pose(p) { const c = cajaDe(p); img.src = `arte/imo/${p}.webp`; Object.assign(img.style, { left: c.left + 'px', top: c.top + 'px', width: c.width + 'px', height: c.height + 'px' }); st.pose = p; }
      function decir(t) { globo.textContent = t; globo.hidden = !t; }
      function botones(si) { bComer.disabled = bPasar.disabled = !si; bSegura.disabled = !si || !st.puedePreguntar; bSegura.classList.toggle('gastado', !st.puedePreguntar); }
      function avisar(t) { aviso.textContent = t; aviso.hidden = false; vida.luego(3200, () => { aviso.hidden = true; }); }
      function ponerPlato() {
        for (const g of raiz.querySelectorAll('.gyoza, .marca')) g.remove();
        gyozas = st.plato.map((_, k) => h('div', { class: 'gyoza cae', style: `left:${xDe(k) - 29}px;top:296px;--dx:${CENTRO - xDe(k)}px;animation-delay:${k * 70}ms`, html: icono('gyoza', 'dib') }));
        raiz.append(...gyozas);
        sonar('cae');
      }
      // Imo piensa un momento y dice lo suyo
      async function turno() {
        if (st.i >= PICA.gyozas) return finDePlato();
        st.fase = 'piensa'; botones(false); veredicto.hidden = true;
        gyozas[st.i].classList.add('ofrecida');
        pose('pensando'); decir('Mmm…');
        await vida.espera(750);
        st.d = loQueDice(st.plato[st.i], etapas[st.n]);
        pose(st.d.picara ? 'ojos-cerrados' : 'base'); decir(uno(FRASES[st.d.dice ? 'pica' : 'no'][st.d.jura ? 'jura' : 'seca'])); sonar('toque');
        st.fase = 'elige'; botones(true);
      }
      // «¿Segura?»: lo repite, y ahí se le nota mucho más (una vez por plato)
      async function preguntar() {
        if (st.fase !== 'elige' || !st.puedePreguntar) return;
        st.fase = 'piensa'; st.puedePreguntar = false; botones(false); sonar('elige');
        pose('pensando'); decir('¿Que si estoy segura?');
        await vida.espera(850);
        st.d = segundaMirada(st.d);
        pose(st.d.picara ? 'ojos-cerrados' : 'base'); decir(uno(st.d.dice ? ['Segurísima: pica.', 'Que sí. Pica.'] : ['Segurísima: no pica.', 'Que no pica.'])); sonar('toque');
        st.fase = 'elige'; botones(true);
      }
      // Mi decisión: la gyoza viaja (hacia mí o hacia Imo) y se ve lo que era
      async function elegir(accion) {
        if (st.fase !== 'elige') return;
        st.fase = 'resuelve'; botones(false); sonar('elige');
        const k = st.i, picaba = st.plato[k], d = st.d, r = resolver(picaba, accion), g = gyozas[k];
        g.classList.remove('ofrecida', 'cae'); g.classList.add(accion === 'comer' ? 'a-mi' : 'a-imo');
        await vida.espera(470);
        g.classList.add('ida');
        st.yo += r.yo; st.imo += r.imo; st.i++;
        st.historia.push({ plato: st.n, k, picaba, dice: d.dice, miente: d.miente, picara: d.picara, jura: d.jura, repetida: !!d.repetida, accion, acierto: r.acierto, yo: r.yo, imo: r.imo });
        if (accion === 'comer' && !picaba) { sonar('bien'); saltar(raiz, '+1', 96, 246, 'bien'); pose(d.miente ? 'apenada' : 'base'); decir(d.miente ? 'Ups… esa era buena.' : uno(['Te lo dije.', 'Buena, ¿verdad?'])); }
        else if (accion === 'comer') { sonar('fuego'); raiz.classList.add('quema'); vida.luego(650, () => raiz.classList.remove('quema')); saltar(raiz, `${icono('fuego')} ¡Pica!`, 70, 236, 'mal'); saltar(raiz, 'Imo +2', 676, 246, 'mal'); pose(d.miente ? 'victoria' : 'feliz'); decir(d.miente ? uno(['¡Caíste! GG.', '¡Ja! Era de wasabi.']) : 'Te avisé…'); }
        else if (picaba) { sonar('fuego'); saltar(raiz, icono('fuego'), CENTRO - 16, 92, 'grande'); saltar(raiz, '+2', 96, 246, 'bien'); pose('apenada'); decir(d.miente ? '¡Aaah! ¡Mi propia trampa!' : '¡Aaah! ¡Pica de verdad!'); }
        else { sonar('mal'); saltar(raiz, 'Imo +2', 676, 246, 'mal'); pose('feliz'); decir(d.miente ? uno(['Gracias. Estaba rica.', 'Mmm. Esa no picaba.']) : '¿Para mí? ¡Gracias!'); }
        veredicto.className = 'pildora ' + (d.miente ? 'rosa' : 'celeste'); veredicto.textContent = d.miente ? 'Mintió' : 'Dijo la verdad'; veredicto.hidden = false;
        raiz.append(h('div', { class: 'marca', style: `left:${xDe(k) - 12}px;top:306px`, html: icono(picaba ? 'fuego' : 'visto') }));
        pintar();
        if (d.miente && d.picara && !st.pista) { st.pista = true; avisar('¿Le viste la cara cuando mintió?'); }
        await vida.espera(1550);
        turno();
      }
      async function finDePlato() {
        if (st.n + 1 < PICA.platos) {
          st.n++; st.i = 0; st.plato = nuevoPlato(); st.puedePreguntar = true; veredicto.hidden = true;
          pose('feliz'); decir(uno(['Otro plato. Ahora miento mejor.', 'Siguiente plato. Atento.']));
          pintar(); ponerPlato();
          await vida.espera(1300);
          return turno();
        }
        st.fase = 'fin';
        const fin = resultado(st.yo, st.imo), aciertos = st.historia.filter(x => x.acierto).length, cazadas = st.historia.filter(x => x.miente && x.acierto).length, mentiras = st.historia.filter(x => x.miente).length;
        pose(fin === 'gana' ? 'apenada' : 'victoria'); decir(fin === 'gana' ? 'GG… me leíste entera.' : fin === 'empate' ? 'Empate. ¿Revancha?' : '¡Gané! ¿Otra?');
        await vida.espera(1100);
        const sube = fin === 'gana' && dificultad < PICA.dificultades;
        if (sube) dificultad++;
        terminar({
          titulo: fin === 'gana' ? '¡Le ganaste a Imo!' : fin === 'empate' ? 'Empate' : 'Ganó Imo',
          texto: fin === 'gana' ? (sube ? `La próxima, Imo miente mejor: <b>nivel ${dificultad}</b>.` : 'Ya le ganaste en su nivel más difícil.') : 'Fíjate en su cara y en cómo lo dice cuando miente.',
          cifras: [[st.yo, 'tus puntos'], [st.imo, 'los de Imo'], [`${aciertos} de ${st.historia.length}`, 'aciertos'], [`${cazadas} de ${mentiras}`, 'mentiras cazadas']],
          gana: fin === 'gana',
        });
      }

      window.__pica = { st, elegir, preguntar, dificultad: () => dificultad, ponerDificultad: n => { dificultad = n; } };
      pose('feliz'); decir(dificultad > 1 ? `Nivel ${dificultad}. Suerte.` : '¿Gyozas? Yo invito.');
      pintar(); ponerPlato(); botones(false);
      vida.luego(1300, turno);
    });
  },
};
