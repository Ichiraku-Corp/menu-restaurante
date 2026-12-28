// PRUEBA 5 · «La mesa 7» (con Dango, en el café dulce): memoria.
// Se ve qué pidió cada puesto, los platos se tapan (y a veces dos se cambian de sitio) y hay que llevar cada plato a quien lo pidió.
import { h, icono, px, uno, azar, mezcla, sonar, saltar } from './sala.js';

export const MESA7 = {
  corazones: 3,
  // cada mesa (ronda): cuántos puestos y cuántos cambios de sitio
  rondas: [[3, 0], [4, 0], [4, 1], [5, 1], [5, 2], [6, 2]],
  mirar: n => 900 + 650 * n,        // milisegundos para memorizar, según los puestos
  platos: ['plato-ramen-tonkotsu', 'plato-ramen-miso', 'plato-ramen-shoyu', 'plato-yakisoba', 'plato-katsudon', 'plato-oyakodon', 'plato-gyozas', 'plato-taiyaki',
    'plato-dango', 'plato-bubble-tea', 'plato-mochi', 'plato-onigiri', 'plato-purin', 'plato-dorayaki', 'plato-ebi-tempura'],
};
const ZONA = { x: 278, ancho: 518, puesto: 84 };       // donde van los puestos, a la derecha de Dango
const xDe = (k, n) => { const paso = Math.min(96, (ZONA.ancho - ZONA.puesto) / Math.max(1, n - 1)), total = paso * (n - 1) + ZONA.puesto; return ZONA.x + (ZONA.ancho - total) / 2 + k * paso; };

export const mesa7 = {
  id: 'mesa7', nombre: 'La mesa 7', anfitrion: 'Con Dango · café dulce', color: '#EC6EA0', tipo: 'Memoria', dura: '2 min',
  retrato: { src: 'arte/dango-moto.webp', estilo: 'width:240px;left:-34px;top:-4px' },
  pasos: [
    'Los clientes de la mesa 7 piden. <b>Memoriza</b> qué plato va en cada puesto.',
    'Los platos se tapan y, a veces, <b>dos se cambian de sitio</b>: síguelos con la vista.',
    'Toca un plato de tu bandeja y luego <b>a quien lo pidió</b>. Tienes <b>3 corazones</b>: cada error cuesta uno.',
  ],
  jugar(raiz, vida) {
    return new Promise(terminar => {
      const st = { ronda: 0, mesas: 0, corazones: MESA7.corazones, fase: 'mira', puestos: [], elegido: null, aciertos: 0, fallos: 0 };

      // --- la pantalla
      raiz.className = 'mesa mesa7';
      const placa = h('div', { class: 'placa', style: 'left:14px;top:12px;display:flex;gap:10px;align-items:center' });
      const globo = h('div', { class: 'globo', style: 'left:286px;top:150px;max-width:330px;font-size:15px;white-space:nowrap' });
      const estado = h('div', { class: 'pildora oro borde estado', style: 'left:286px;top:204px' });
      const titulo = h('h4', { style: 'left:282px;top:269px', texto: 'Tu bandeja · toca un plato y luego a quien lo pidió' });
      raiz.replaceChildren(
        h('div', { class: 'detras' }, h('img', { src: 'arte/dango-moto.webp', alt: '', draggable: 'false', style: 'left:-76px;top:-4px;width:410px' })),
        h('div', { class: 'tablero' }), placa, globo, estado,
        h('div', { class: 'bandeja', style: 'left:262px;top:260px;width:570px;height:116px' }), titulo);
      let delJuego = [];        // lo que se quita al cambiar de mesa: puestos, números y platos de la bandeja

      function pintarPlaca() {
        placa.innerHTML = `<span style="font-weight:900;font-size:15px">Mesa 7 · pedido ${st.ronda + 1} de ${MESA7.rondas.length}</span><span class="corazones" id="mesa7Corazones">${icono('corazon').repeat(st.corazones)}${icono('corazon-vacio').repeat(MESA7.corazones - st.corazones)}</span>`;
      }
      const decir = t => { globo.textContent = t; };
      const avisar = t => { estado.textContent = t; };
      function cara(p, tapada) {
        const c = p.el.firstChild;
        c.classList.remove('voltea'); void c.offsetWidth; c.classList.add('voltea');
        c.classList.toggle('tapada', tapada); c.innerHTML = tapada ? '?' : px(p.plato, 56);
      }

      // --- una mesa
      async function mesa() {
        const [n, cambios] = MESA7.rondas[st.ronda];
        st.fase = 'mira'; st.elegido = null;
        for (const e of delJuego) e.remove();
        const platos = mezcla(MESA7.platos).slice(0, n);
        st.puestos = platos.map((plato, k) => ({ k, plato, sitio: k, servido: false, el: null }));
        const numeros = platos.map((_, k) => h('div', { class: 'pildora blanca numero', style: `left:${xDe(k, n) + 20}px;top:116px`, texto: `Puesto ${k + 1}` }));
        for (const p of st.puestos) p.el = h('button', { class: 'puesto', type: 'button', 'data-puesto': p.k, style: `left:${xDe(p.k, n)}px;top:24px`, onclick: () => alPuesto(p) }, h('div', { class: 'carta', html: px(p.plato, 56) }));
        const bandeja = mezcla(platos).map((plato, i) => h('button', { class: 'carta plato-b', type: 'button', 'data-plato': plato, disabled: true, style: `left:${262 + (570 - (n * 74 + (n - 1) * 16)) / 2 + i * 90}px;top:294px`, html: px(plato, 52), onclick: () => alPlato(plato) }));
        st.bandeja = bandeja;
        delJuego = [...numeros, ...st.puestos.map(p => p.el), ...bandeja];
        raiz.append(...delJuego);
        pintarPlaca(); sonar('campana');
        decir(uno(['¡Mesa 7! Mira qué pidió cada quien.', 'Pedido nuevo. ¡Memoriza!'])); avisar(`Memoriza: ${n} platos`);
        await vida.espera(MESA7.mirar(n));
        st.fase = 'tapa'; sonar('voltea'); for (const p of st.puestos) cara(p, true);
        avisar('Se taparon…');
        await vida.espera(650);
        for (let c = 0; c < cambios; c++) {
          st.fase = 'cambia'; decir('¡Ojo! Se cambian de sitio…'); avisar('Síguelos con la vista');
          const [a, b] = mezcla(st.puestos).slice(0, 2);
          a.el.classList.add('sube'); b.el.classList.add('sube'); sonar('sube');
          await vida.espera(260);
          [a.sitio, b.sitio] = [b.sitio, a.sitio];
          a.el.style.left = xDe(a.sitio, n) + 'px'; b.el.style.left = xDe(b.sitio, n) + 'px';
          await vida.espera(820);
          a.el.classList.remove('sube'); b.el.classList.remove('sube');
          await vida.espera(300);
        }
        st.fase = 'sirve'; for (const b of bandeja) b.disabled = false;
        decir('¿A quién le llevo cada plato?'); avisar('Toca un plato de la bandeja');
      }
      // Tocar un plato de la bandeja: queda elegido (o se suelta si ya lo estaba)
      function alPlato(plato) {
        if (st.fase !== 'sirve') return;
        st.elegido = st.elegido === plato ? null : plato; sonar('elige');
        for (const b of st.bandeja) b.classList.toggle('elegida', b.dataset.plato === st.elegido);
        avisar(st.elegido ? 'Ahora toca a quien lo pidió' : 'Toca un plato de la bandeja');
      }
      // Tocar un puesto: le llevo el plato elegido
      function alPuesto(p) {
        if (st.fase !== 'sirve' || p.servido) return;
        if (!st.elegido) { avisar('Primero toca un plato de la bandeja'); sonar('tic'); estado.classList.remove('tiembla'); void estado.offsetWidth; estado.classList.add('tiembla'); return; }
        const b = st.bandeja.find(x => x.dataset.plato === st.elegido), x = xDe(p.sitio, st.puestos.length) + 20, y = 108;
        if (p.plato === st.elegido) {
          p.servido = true; st.aciertos++; st.elegido = null;
          cara(p, false); p.el.classList.add('servido'); b.classList.remove('elegida'); b.classList.add('usada'); b.disabled = true;
          sonar('bien'); saltar(raiz, icono('visto'), x + 6, y - 40, 'grande');
          if (st.puestos.every(q => q.servido)) return mesaServida();
          decir(uno(['¡Ese era!', '¡Bien!', '¡Sí!'])); avisar('Toca otro plato');
        } else {
          st.fallos++; st.corazones--; pintarPlaca();
          sonar('mal'); p.el.classList.remove('mal'); void p.el.offsetWidth; p.el.classList.add('mal'); saltar(raiz, 'No era', x - 6, y - 40, 'mal');
          if (st.corazones <= 0) return sinCorazones();
          decir(uno(['¡Ese no lo pidió!', 'Uy… ese no.'])); avisar('Prueba con otro puesto');
        }
      }
      async function mesaServida() {
        st.fase = 'pausa'; st.mesas++; st.ronda++;
        sonar('premio'); decir(uno(['¡Mesa servida!', '¡Todos contentos!'])); avisar('¡Perfecto!');
        await vida.espera(1500);
        if (st.ronda < MESA7.rondas.length) return mesa();
        fin();
      }
      async function sinCorazones() {
        st.fase = 'pausa'; decir('Se enredaron los platos…'); avisar('Así era la mesa');
        for (const p of st.puestos) if (!p.servido) cara(p, false);
        await vida.espera(2200);
        fin();
      }
      function fin() {
        st.fase = 'fin';
        const todas = st.mesas >= MESA7.rondas.length;
        terminar({
          titulo: todas ? '¡Mesa 7 impecable!' : st.mesas >= 3 ? 'Buena memoria' : 'Se enredaron los platos',
          texto: todas ? 'Dango te presta la bandeja cuando quieras.' : 'Truco: di los platos en voz baja, en orden, y sigue con la vista a los que se cambian.',
          cifras: [[`${st.mesas} de ${MESA7.rondas.length}`, 'pedidos servidos'], [st.aciertos, 'platos bien llevados'], [st.fallos, 'equivocaciones'], [st.corazones, 'corazones']],
          gana: st.mesas >= 3,
        });
      }

      window.__mesa7 = { st };
      mesa();
    });
  },
};
