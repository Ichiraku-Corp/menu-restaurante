// PRUEBA 2 · «El tazón perfecto» (con Miso, en la barra de ramen): la pantalla. Las reglas están en tazon-reglas.js.
// Los ingredientes pasan de uno en uno: a cada uno le digo «al tazón» o «pasa». Caben 5. Una receta completa vale el doble.
import { h, icono, px, uno, sonar, saltar } from './sala.js';
import { TAZON, INGREDIENTES, RECETAS, valorDe, recetasAhora, puntosDe, nuevoCliente, queToca, mejorTazon, estrellasDe } from './tazon-reglas.js';

const DIBUJO = { carne: 'carne', mar: 'ola', verde: 'hoja', cremoso: 'huevo' };
const CORTO = { carne: 'mucha carne', mar: 'sabor a mar', verde: 'vegetales', cremoso: 'cremoso' };
const X_HUECO = k => 196 + k * 52;

export const tazon = {
  id: 'tazon', nombre: 'El tazón perfecto', anfitrion: 'Con Miso · barra de ramen', color: '#F38C32', tipo: 'Decidir y arriesgar', dura: '2 min',
  retrato: { src: 'arte/miso.webp', estilo: 'width:150px;left:1px;top:2px' },
  pasos: [
    'Cada cliente tiene un <b>antojo</b>. Lo que coincide con su antojo vale <b>3</b>; lo demás vale 1.',
    'Pasan <b>8 ingredientes, de uno en uno</b>, y en el tazón caben <b>5</b>. A cada uno: <b>al tazón</b> o <b>pasa</b>. Lo que pasa, no vuelve.',
    'Si juntas los 4 ingredientes de un <b>plato de la carta</b>, el tazón vale <b>el doble</b>. Siempre viene completa al menos una receta.',
  ],
  jugar(raiz, vida) {
    return new Promise(terminar => {
      const st = { n: 0, cliente: null, i: 0, tomadas: [], pasadas: [], fase: 'entra', estrellas: [], puntos: 0, recetas: 0, perfectos: 0, ultimo: null };

      // --- la pantalla
      raiz.className = 'mesa tazon';
      const comanda = h('div', { class: 'comanda' });
      const globo = h('div', { class: 'globo', style: 'left:172px;top:84px;max-width:260px;font-size:13.5px;padding:6px 11px;white-space:nowrap', hidden: true });
      const marcador = h('div', { class: 'placa', style: 'left:440px;top:8px;width:154px' });
      const huecos = Array.from({ length: TAZON.caben }, (_, k) => h('div', { class: 'carta hueco vacio', style: `left:${X_HUECO(k)}px;top:142px` }));
      const total = h('div', { class: 'total', style: 'left:462px;top:142px' });
      const nota = h('div', { class: 'pildora oro receta', style: 'left:196px;top:203px', hidden: true });
      const panel = h('div', { class: 'recetas' });
      const pasaron = h('div', { class: 'pasaron', style: 'left:14px;top:266px' });
      const quedan = h('div', { class: 'pildora blanca borde', style: 'left:14px;top:346px;font-size:11.5px' });
      const aviso = h('div', { class: 'pildora rosa borde', style: 'left:330px;top:231px;z-index:9', hidden: true });
      const bPasar = h('button', { class: 'boton claro', id: 'tazonPasar', type: 'button', style: 'left:158px;top:284px;width:192px;height:80px', html: 'Pasa<small>no vuelve</small>', onclick: () => pasar(false) });
      const bTomar = h('button', { class: 'boton', id: 'tazonTomar', type: 'button', style: 'left:494px;top:284px;width:192px;height:80px', html: 'Al tazón<small></small>', onclick: () => tomar(false) });
      const carta = h('div', { class: 'carta llega', style: 'left:366px;top:252px', hidden: true });
      const veredicto = h('div', { class: 'veredicto', style: 'left:232px;top:252px', hidden: true });
      const bSigue = h('button', { class: 'boton oro', id: 'tazonSigue', type: 'button', style: 'left:548px;top:288px;width:142px;height:66px', hidden: true, onclick: siguiente });
      raiz.replaceChildren(
        h('div', { class: 'detras' }, h('img', { src: 'arte/miso.webp', alt: '', draggable: 'false', style: 'left:-6px;top:10px;width:170px' })),
        h('div', { class: 'tablero' }),
        comanda, globo, marcador,
        h('h4', { class: 'rotulo', style: 'left:197px;top:126px', texto: 'Tu tazón' }), ...huecos, total, nota, panel,
        h('h4', { class: 'rotulo madera', style: 'left:15px;top:250px', texto: 'Pasaron' }), pasaron, quedan, aviso,
        h('div', { class: 'leyenda', style: 'left:700px;top:262px', html: `<b>Cuánto vale</b><span>Lo del antojo: <b>3</b></span><span>Lo demás: <b>1</b></span><span>Receta completa: <b>×2</b></span>` }),
        bPasar, carta, bTomar, veredicto, bSigue);

      let relojGlobo = 0;
      function decir(t, ms = 1900) { vida.quita(relojGlobo); globo.textContent = t; globo.hidden = !t; if (t) relojGlobo = vida.luego(ms, () => { globo.hidden = true; }); }
      function botones(si) { bPasar.disabled = bTomar.disabled = !si; }
      function avisar(t) { aviso.textContent = t; aviso.hidden = !t; }
      function pintarMarcador() {
        const e = st.estrellas.reduce((a, b) => a + b, 0);
        marcador.innerHTML = `<div class="tanteo"><span>${icono('estrella')} <b id="tazonEstrellas">${e}</b></span><span>Pts <b id="tazonPuntos">${st.puntos}</b></span></div>`;
      }
      function pintarComanda() {
        comanda.innerHTML = `<h4>Cliente ${st.n + 1} de ${TAZON.clientes} · lo quiere con</h4><div class="quiere">${st.cliente.antojo.map(t => `<span>${icono(DIBUJO[t])}${CORTO[t]}</span>`).join('')}</div>`;
      }
      function pintarTazon() {
        huecos.forEach((e, k) => { const x = st.tomadas[k]; e.className = 'carta hueco' + (x ? '' : ' vacio'); e.innerHTML = x ? px('ing-' + x, 36) : ''; });
        const p = puntosDe(st.tomadas, st.cliente.antojo);
        total.innerHTML = `<b id="tazonTotal">${p.total}</b><span>${p.receta ? `${p.suma} × ${TAZON.receta}` : 'puntos'}</span>`;
        total.classList.toggle('doble', !!p.receta);
      }
      function pintarPasaron() { pasaron.innerHTML = st.pasadas.map(x => `<span>${px('ing-' + x, 24)}</span>`).join(''); }
      // El cuadro de recetas: lo que ya tengo, lo que dejé pasar (esa receta se pierde) y a cuáles les sirve la carta de ahora
      function pintarRecetas(deAhora) {
        const ahora = recetasAhora(st.tomadas, st.pasadas);
        panel.replaceChildren(h('h4', { texto: 'Recetas de la carta · valen el doble' }), ...ahora.map(r => {
          const R = RECETAS[r.id], sirve = deAhora && !r.muerta && r.faltan.includes(deAhora);
          return h('div', { class: 'rec' + (r.hecha ? ' hecha' : r.muerta ? ' muerta' : '') + (sirve ? ' toca' : ''), 'data-receta': r.id },
            h('span', { html: px(R.plato, 24) }), h('b', { texto: R.nombre }),
            h('span', { class: 'ings', html: R.lleva.map(x => px('ing-' + x, 22, st.tomadas.includes(x) ? 'tengo' : st.pasadas.includes(x) ? 'paso' : x === deAhora ? 'esta' : '')).join('') }));
        }));
        return ahora;
      }
      function pintarCarta(x) {
        const I = INGREDIENTES[x], v = valorDe(x, st.cliente.antojo);
        carta.innerHTML = `${px('ing-' + x, 64)}<b>${I.nombre}</b><div class="da">${I.da.map(d => (d === 'base' ? '<i>base</i>' : icono(DIBUJO[d], st.cliente.antojo.includes(d) ? 'si' : ''))).join('')}</div><span class="vale${v >= TAZON.vale.antojo ? ' si' : ''}">+${v}</span>`;
        carta.hidden = false; carta.classList.remove('cae', 'se-va', 'entra'); void carta.offsetWidth; carta.classList.add('cae');
        bTomar.querySelector('small').textContent = `vale +${v}`;
      }

      // --- un cliente
      async function cliente() {
        st.cliente = nuevoCliente(); st.i = 0; st.tomadas = []; st.pasadas = []; st.fase = 'entra';
        veredicto.hidden = true; bSigue.hidden = true; nota.hidden = true; avisar(''); carta.hidden = true;
        bPasar.hidden = bTomar.hidden = false; botones(false);
        pintarComanda(); pintarTazon(); pintarPasaron(); pintarRecetas(null); pintarMarcador();
        quedan.textContent = `Quedan ${TAZON.llegan} por pasar`;
        sonar('campana'); decir(uno(['¡Marchando un tazón!', 'Cliente nuevo. Ojo al antojo.', '¡Oído, barra!']));
        await vida.espera(800);
        siguienteCarta();
      }
      async function siguienteCarta() {
        if (st.i >= TAZON.llegan) return resultado();
        const x = st.cliente.cartas[st.i], faltan = TAZON.llegan - st.i, toca = queToca(st.tomadas, faltan);
        quedan.textContent = faltan > 1 ? `Quedan ${faltan - 1} por pasar` : 'Es el último';
        pintarCarta(x); pintarRecetas(toca === 'llena' ? null : x); sonar('cae');
        if (toca === 'elige') { avisar(''); st.fase = 'elige'; botones(true); return; }
        botones(false);
        if (toca === 'entra') { st.fase = 'entra'; avisar('Entra solo: quedan tantos como huecos'); await vida.espera(800); return tomar(true); }
        st.fase = 'llena'; avisar('Tazón lleno. Mira lo que venía…'); await vida.espera(620); return pasar(true);
      }
      async function tomar(solo) {
        if (solo ? st.fase !== 'entra' : st.fase !== 'elige') return;
        st.fase = 'mueve'; botones(false);
        const x = st.cliente.cartas[st.i], v = valorDe(x, st.cliente.antojo), antes = recetasAhora(st.tomadas, st.pasadas);
        st.tomadas.push(x); st.i++;
        carta.classList.remove('cae'); carta.classList.add('entra');
        sonar(v >= TAZON.vale.antojo ? 'bien' : 'elige'); saltar(raiz, `+${v}`, X_HUECO(st.tomadas.length - 1) + 4, 108, v >= TAZON.vale.antojo ? 'bien' : '');
        pintarTazon();
        const ahora = pintarRecetas(null), hecha = ahora.find(r => r.hecha && !antes.find(a => a.id === r.id).hecha), casi = ahora.find(r => !r.muerta && !r.hecha && r.faltan.length === 1);
        if (hecha) { sonar('premio'); nota.innerHTML = `${icono('estrella')} ¡Receta! ${RECETAS[hecha.id].nombre}: vale el doble`; nota.hidden = false; decir(`¡${RECETAS[hecha.id].nombre}! ¡Así se hace!`); total.classList.add('late'); vida.luego(400, () => total.classList.remove('late')); }
        else if (casi && !ahora.some(r => r.hecha)) { nota.innerHTML = `Te falta 1 para ${RECETAS[casi.id].nombre}: ${px('ing-' + casi.faltan[0], 20)}`; nota.hidden = false; }
        else if (!ahora.some(r => r.hecha)) nota.hidden = true;
        await vida.espera(hecha ? 900 : 420);
        siguienteCarta();
      }
      async function pasar(solo) {
        if (solo ? st.fase !== 'llena' : st.fase !== 'elige') return;
        st.fase = 'mueve'; botones(false);
        const x = st.cliente.cartas[st.i], antes = recetasAhora(st.tomadas, st.pasadas);
        // con el tazón ya lleno: ¿este era justo el que me faltaba para una receta?
        const faltaba = solo ? recetasAhora(st.tomadas, st.pasadas, 9).find(r => !r.muerta && r.faltan.length === 1 && r.faltan[0] === x) : null;
        st.pasadas.push(x); st.i++;
        carta.classList.remove('cae'); carta.classList.add('se-va');
        sonar('voltea'); pintarPasaron();
        const ahora = pintarRecetas(null);
        // ¿se me acaba de morir una receta que llevaba adelantada?
        const perdida = solo ? null : ahora.find(r => r.muerta && r.tengo >= 2 && !antes.find(a => a.id === r.id).muerta);
        if (perdida) { sonar('mal'); decir(`Uy… adiós, ${RECETAS[perdida.id].nombre}.`); if (!ahora.some(r => r.hecha)) nota.hidden = true; }
        else if (faltaba && !ahora.some(r => r.hecha)) { sonar('mal'); decir(`¡Uy! Era el que faltaba para ${RECETAS[faltaba.id].nombre}.`, 2400); }
        await vida.espera(solo ? 520 : 380);
        siguienteCarta();
      }
      // El cliente prueba el tazón: puntos, estrellas (comparado con el mejor que se podía) y a por el siguiente
      function resultado() {
        st.fase = 'resultado'; carta.hidden = true; avisar(''); bPasar.hidden = bTomar.hidden = true;
        const p = puntosDe(st.tomadas, st.cliente.antojo), mejor = mejorTazon(st.cliente.cartas, st.cliente.antojo), e = estrellasDe(p.total, mejor.total);
        st.estrellas.push(e); st.puntos += p.total; if (p.receta) st.recetas++; if (p.total >= mejor.total) st.perfectos++;
        st.ultimo = { total: p.total, mejor: mejor.total, estrellas: e, receta: p.receta };
        veredicto.innerHTML = `<div class="estrellas">${[1, 2, 3].map(k => icono(k <= e ? 'estrella' : 'estrella-vacia')).join('')}</div><b>${p.total} puntos${p.receta ? ` · ${RECETAS[p.receta].nombre}` : ''}</b>`
          + (p.total >= mejor.total ? '<span>¡Era el mejor tazón posible!</span>' : `<span>El mejor era ${mejor.total}${mejor.receta ? ` (${RECETAS[mejor.receta].nombre})` : ''}:</span><div class="mejor">${mejor.elegidos.map(x => px('ing-' + x, 22)).join('')}</div>`);
        veredicto.hidden = false;
        bSigue.textContent = st.n + 1 < TAZON.clientes ? 'Siguiente cliente' : 'Ver cómo te fue'; bSigue.hidden = false;
        sonar(e === 3 ? 'premio' : e === 2 ? 'bien' : 'mal');
        decir(e === 3 ? uno(['¡Quedó feliz!', '¡Tazón de campeonato!']) : e === 2 ? uno(['Le gustó. Se podía más.', 'Nada mal.']) : uno(['Uf… se lo comió por educación.', 'Mmm. A la próxima.']), 2600);
        pintarMarcador();
      }
      function siguiente() {
        if (st.fase !== 'resultado') return;
        sonar('toque');
        if (st.n + 1 < TAZON.clientes) { st.n++; cliente(); return; }
        st.fase = 'fin';
        const e = st.estrellas.reduce((a, b) => a + b, 0), tope = TAZON.clientes * 3;
        terminar({
          titulo: e >= 12 ? '¡Servicio redondo!' : e >= 9 ? 'Buen servicio' : 'La barra te ganó',
          texto: e >= 12 ? 'Miso te deja la barra cuando quieras.' : e >= 9 ? 'Para las 3 estrellas casi siempre hace falta la receta.' : 'Mira el cuadro de recetas: si dejas pasar un ingrediente, esa receta se pierde.',
          cifras: [[`${e} de ${tope}`, 'estrellas'], [st.puntos, 'puntos'], [`${st.recetas} de ${TAZON.clientes}`, 'recetas logradas'], [st.perfectos, 'tazones perfectos']],
          gana: e >= 9,
        });
      }

      window.__tazon = { st, tomar: () => tomar(false), pasar: () => pasar(false), siguiente };
      cliente();
    });
  },
};
