// PRUEBA 3 · «¡Marcha!» (con Miso, en la barra de ramen): la pantalla. Las reglas están en marcha-reglas.js.
// Cuelgan los pedidos; se arman tocando los ingredientes en orden, antes de que al cliente se le acabe la paciencia.
import { h, icono, px, uno, sonar, saltar } from './sala.js';
import { MARCHA, nuevoTurno, avanzar, elegir, tocar, notaDe } from './marcha-reglas.js';

const LLAMA = { tonkotsu: '¡Marcha un tonkotsu!', miso: '¡Marcha un miso!', shoyu: '¡Marcha un shoyu!', gyozas: '¡Marchan gyozas!' };
const PASO = 0.1;        // segundos de juego que avanza cada tic

export const marcha = {
  id: 'marcha', nombre: '¡Marcha!', anfitrion: 'Con Miso · barra de ramen', color: '#F38C32', tipo: 'Rapidez', dura: '75 s',
  retrato: { src: 'arte/miso.webp', estilo: 'width:150px;left:1px;top:2px' },
  pasos: [
    'Arriba cuelgan los <b>pedidos</b>. El dorado es el que estás armando (toca otro para cambiar).',
    'Toca sus ingredientes <b>en orden</b>, de izquierda a derecha. Si te equivocas, el cliente pierde paciencia.',
    'Servir rápido y <b>varios seguidos</b> deja más propina. El turno dura <b>75 segundos</b>.',
  ],
  jugar(raiz, vida) {
    return new Promise(terminar => {
      const st = nuevoTurno();

      // --- la pantalla
      raiz.className = 'mesa marcha';
      const globo = h('div', { class: 'globo', style: 'left:176px;top:146px;max-width:200px;font-size:15px', hidden: true });
      const plato = h('img', { class: 'px plato-arma', alt: '', draggable: 'false', style: 'left:412px;top:136px;width:96px;height:96px', hidden: true });
      const cuenta = h('div', { class: 'pildora blanca borde', style: 'left:516px;top:174px', hidden: true });
      const datos = h('div', { class: 'placa', style: 'left:606px;top:134px;width:226px;display:grid;gap:4px' });
      const barraTurno = h('i');
      const turno = h('div', { class: 'turno', style: 'left:617px;top:218px;width:204px' }, barraTurno);
      const bandeja = MARCHA.bandeja.map((ing, k) => h('button', { class: 'carta ingrediente', type: 'button', 'data-ing': ing, style: `left:${26 + k * 80}px;top:262px`,
        html: `${px('ing-' + ing, 48)}<span>${MARCHA.nombres[ing]}</span>`, onpointerdown: e => { e.preventDefault(); alTocar(ing); } }));
      raiz.replaceChildren(
        h('div', { class: 'detras' }, h('img', { src: 'arte/miso.webp', alt: '', draggable: 'false', style: 'left:0;top:30px;width:184px' })),
        h('div', { class: 'tablero' }),
        h('div', { class: 'riel' }),
        globo, h('div', { class: 'sombra', style: 'left:398px;top:224px;width:124px;height:18px' }), plato, cuenta, datos, turno, ...bandeja);
      const els = new Map();      // los pedidos colgados: id → { el, barra, ings }
      const boton = ing => bandeja[MARCHA.bandeja.indexOf(ing)];

      let relojGlobo = 0;
      function decir(t, ms = 1500) { vida.quita(relojGlobo); globo.textContent = t; globo.hidden = false; relojGlobo = vida.luego(ms, () => { globo.hidden = true; }); }
      function colgar(p) {
        const P = MARCHA.platos[p.plato], barra = h('i');
        const ings = P.lleva.map(x => h('img', { class: 'px', src: `arte/px/ing-${x}.png`, width: 26, height: 26, alt: '', draggable: 'false' }));
        const el = h('button', { class: 'carta pedido entra', type: 'button', 'data-id': p.id, 'data-plato': p.plato, style: `left:${214 + p.gancho * 180}px;top:12px`,
          onpointerdown: () => { if (elegir(st, p.id) === p.id) { sonar('toque'); pintar(); } } },
          h('div', { class: 'cab', html: `${px(P.plato, 40)}<b>${P.nombre}<span>mesa ${p.mesa}</span></b>` }),
          h('div', { class: 'ings' }, ings),
          h('div', { class: 'barra' }, barra));
        els.set(p.id, { el, barra, ings });
        raiz.append(el);
      }
      function descolgar(p, clase) { const e = els.get(p.id); if (!e) return; els.delete(p.id); e.el.classList.remove('entra', 'tiembla'); e.el.classList.add(clase); setTimeout(() => e.el.remove(), 380); }
      function pintar() {
        for (const p of st.pedidos) {
          const e = els.get(p.id); if (!e) continue;
          e.el.classList.toggle('activo', p.id === st.activo);
          e.ings.forEach((img, k) => { img.classList.toggle('hecho', k < p.paso); img.classList.toggle('toca', p.id === st.activo && k === p.paso); });
          const f = Math.max(0, p.queda / p.paciencia);
          e.barra.style.width = (100 * f).toFixed(1) + '%'; e.barra.className = f < 0.25 ? 'poco' : f < 0.5 ? 'medio' : '';
        }
        const a = st.pedidos.find(p => p.id === st.activo);
        plato.hidden = cuenta.hidden = !a;
        if (a) {
          const P = MARCHA.platos[a.plato], src = `arte/px/${P.plato}.png`;
          if (!plato.src.endsWith(src)) plato.src = src;
          plato.style.opacity = 0.3 + 0.7 * a.paso / P.lleva.length; plato.style.filter = `saturate(${0.3 + 0.7 * a.paso / P.lleva.length})`;
          cuenta.textContent = `${a.paso} de ${P.lleva.length}`;
        }
        datos.innerHTML = `<div class="tanteo" style="font-size:14px"><span>${icono('moneda')} Propinas</span><b id="marchaPropinas">${st.propinas}</b></div>`
          + `<div class="tanteo" style="font-size:14px"><span>Seguidos</span><b id="marchaRacha">×${st.racha}</b></div><div class="mini">Queda de turno: ${Math.max(0, Math.ceil(MARCHA.dura - st.t))} s</div><div style="height:7px"></div>`;
        const queda = Math.max(0, 1 - st.t / MARCHA.dura);
        barraTurno.style.width = (100 * queda).toFixed(1) + '%'; turno.classList.toggle('poco', MARCHA.dura - st.t <= 10);
      }
      // Tocar un ingrediente de la bandeja
      function alTocar(ing) {
        if (st.fin) return;
        const r = tocar(st, ing), b = boton(ing);
        if (r.tipo === 'nada') return;
        if (r.tipo === 'fallo') {
          sonar('mal'); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no', 'tiembla'); setTimeout(() => b.classList.remove('no', 'tiembla'), 360);
          const e = els.get(r.pedido.id); if (e) { e.el.classList.remove('tiembla'); void e.el.offsetWidth; e.el.classList.add('tiembla'); }
        } else {
          b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 180);
          plato.classList.remove('late'); void plato.offsetWidth; plato.classList.add('late');
          if (r.tipo === 'bien') sonar(['tic', 'elige', 'toque'][Math.min(2, r.pedido.paso - 1)]);
          else {
            sonar(st.racha === 3 || st.racha === 6 ? 'premio' : 'bien');
            saltar(raiz, `+${r.propina}`, 440, 120, 'bien');
            if (st.racha === 3 || st.racha === 6) decir(st.racha === 3 ? '¡Tres seguidos! Más propina.' : '¡Seis seguidos! ¡Imparable!');
            else if (r.rapido && Math.random() < 0.3) decir(uno(['¡Sale!', '¡Volando!', '¡Eso!']), 900);
            descolgar(r.pedido, 'sale');
          }
        }
        pintar();
      }
      // El reloj del turno
      let ultimoSeg = -1;
      const reloj = vida.cada(PASO * 1000, () => {
        for (const x of avanzar(st, PASO)) {
          if (x.tipo === 'llega') { colgar(x.pedido); sonar('cae'); decir(LLAMA[x.pedido.plato]); }
          else if (x.tipo === 'perdido') { descolgar(x.pedido, 'perdido'); sonar('mal'); decir(`¡Se nos fue la mesa ${x.pedido.mesa}!`); saltar(raiz, 'Se fue', 250 + x.pedido.gancho * 180, 60, 'mal'); }
          else if (x.tipo === 'fin') {
            vida.quita(reloj); pintar(); sonar('campana'); decir('¡Se acabó el turno!', 4000);
            for (const p of [...st.pedidos]) descolgar(p, 'sale');
            const nota = notaDe(st.propinas);
            vida.luego(1100, () => terminar({
              titulo: nota,
              texto: st.propinas >= MARCHA.notas[0][0] ? 'Miso quiere contratarte.' : st.propinas >= MARCHA.notas[1][0] ? 'Sirve varios seguidos sin fallar y la propina sube.' : 'Truco: los tres ramen empiezan igual: caldo y fideos.',
              cifras: [[st.propinas, 'propinas'], [st.hechos, 'pedidos servidos'], [st.perdidos, 'se fueron'], [`×${st.mejorRacha}`, 'mejor racha']],
              gana: st.propinas >= MARCHA.notas[1][0],
            }));
            return;
          }
        }
        const seg = Math.ceil(MARCHA.dura - st.t);
        if (seg !== ultimoSeg) { ultimoSeg = seg; if (seg <= 10 && seg > 0) sonar('tic'); }
        pintar();
      });

      window.__marcha = { st, tocar: alTocar, elegir: id => { elegir(st, id); pintar(); } };
      pintar(); decir('¡Empieza el turno!', 1200);
    });
  },
};
