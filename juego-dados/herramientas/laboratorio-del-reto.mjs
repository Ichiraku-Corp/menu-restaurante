// EL LABORATORIO DEL RETO: robots que juegan miles de partidas con las reglas de verdad (web/js/reglas.js y los niveles
// de web/js/rival.js), sin dibujar nada, para afinar los números: lo que pone la rival en cada ronda, cuánto cuesta
// cada cosa y qué tan difícil queda la partida.
//
// El reto: al empezar la ronda la rival pone en la mesa sus combinaciones; el jugador tiene unas jugadas, de hasta 5
// dados de su mano de 8, para romperlas todas. Cada jugada ataca una combinación; si sobra fuerza sigue con la de al
// lado (combo) y salen dados de regalo. Después de cada jugada la rival refuerza una combinación o lanza un dado
// negativo. Los dados del jugador suben de nivel combinándose (4 → 6 → 8 → 20 caras).
//
// uso: node laboratorio-del-reto.mjs <modo> [clave=valor …]
//   corrida     partidas enteras de 10 rondas: cuántas se ganan, hasta dónde se llega y cuántas jugadas sobran.
//   jugadas     lo que vale una jugada del jugador en cada ronda (su fuerza), con cada manera de comprar y de combinar,
//               al lado de lo que vale una combinación de la rival. Sirve para decidir cuánto debe poner en cada nivel.
//   tableros    lo que pone la rival en cada nivel (sus combinaciones, lo que valen y con qué refuerza).
//   articulos   cuánto ayuda cada cosa de la tienda (fuerza de más por jugada, y rondas ganadas) en un nivel: nivel=5
//   combos      cada cuánto sale cada combo en la mejor jugada de una mano de 8, con dados de cada tamaño.
//   claves: partidas=400 · jugador=cabeza|automatico · politica=<parte del nombre> · combina=<parte del nombre> ·
//           semilla=1 · escala=1.1 (sube lo que pone la rival en las rondas 2 a 10)
import { MAX_TIRO, MANO, RONDAS, TIENDA, DADOS, TALLAS, RESPUESTA, COMBINA, OTRAS_OFERTAS, MIN_SACO, JUGADAS, aRelanzar, esFloja, esNumero, valorDe, caraAlta, definir, nuevaCorrida, comprar, puedeComprar, precioDe,
  objetivos, ofertasDeTienda, premioDeRonda, jugadasDe, cuentaDeJugada, cuentaDeGrupo, valeGrupo, gruposEnPie, siguienteDe, masAltoDeGrupo, asaltar, reforzar, ponerGrupo, cambiar, sePuedeCambiar, negativoEnMano,
  seCombinan, combinar, tallaDe, libresDe, regaloDe, restaDe } from '../web/js/reglas.js';
import { NIVELES, tableroDe, objetosDeNivel, planDe, refuerzoDe, tirarNegativo, otroGrupo } from '../web/js/rival.js';

const args = Object.fromEntries(process.argv.slice(3).map(a => a.split('=')).map(([k, v]) => [k, v === undefined ? true : v]));
const modo = process.argv[2] || 'corrida', N = +args.partidas || 400, ESCALA = +args.escala || 1;
// un azar que se puede repetir (mismo número de semilla, mismas partidas)
function azarDe(semilla) { let a = semilla >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mezclar = (l, r) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const media = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { const o = [...a].sort((x, y) => x - y); return o.length ? o[Math.min(o.length - 1, Math.floor(p * o.length))] : 0; };
const nivelDe = n => { const x = NIVELES[n - 1]; return n > 1 && ESCALA !== 1 ? { ...x, total: x.total.map(v => Math.round(v * ESCALA)), vale: x.vale.map(v => Math.round(v * ESCALA)) } : x; };
const mediaDe = d => media(d.caras.map(x => valorDe(x) || 0));          // lo que vale un dado de media

// ---------------------------------------------------------------- una ronda del jugador
// Cada dado de la ronda es { d: su dado de la corrida, tipo, cara, menos, candado }. «tipo»: su nombre en las reglas
// (lleva sus caras de ahora: las compradas y las de combinar).
let serie = 0;
const tipoDe = d => definir('lab' + (d.k !== undefined ? d.k : 'x' + (serie++ % 400)), d.base, d.caras);
const paraReglas = g => g.map(x => ({ tipo: x.tipo, cara: x.cara, menos: x.menos }));

// LA MEJOR JUGADA con esta mano, para quien juega con cabeza: qué dados (hasta 5) y contra cuál combinación.
// Prueba todos los grupos de dados y todas las combinaciones en pie, y se queda con la que más rompe; entre las que
// rompen lo mismo, la que gasta menos (así guarda sus mejores dados para la jugada siguiente).
function mejorJugada(mano, t, e, c, mios, regalo) {
  const n = mano.length, enPie = gruposEnPie(t), vals = Object.fromEntries(enPie.map(i => [i, valeGrupo(t, i)]));
  const con = { objetos: c.objetos, copia: 0, primera: e.jugadas === 0, resta: e.resta };
  let mejor = null;
  for (let m = 1; m < (1 << n); m++) {
    const g = [];
    let libre = true;
    for (let i = 0; i < n; i++) if (m & (1 << i)) { if (mano[i].candado) { libre = false; break; } g.push(mano[i]); }
    if (!libre || g.length > MAX_TIRO) continue;
    if (mios.calculabot) g.sort((a, b) => (valorDe(b.cara) || 0) - (valorDe(a.cara) || 0));       // el que más vale, primero: lo triplica el Calculabot
    const caras = g.map(x => x.cara), conPoder = caras.includes('calavera') || caras.includes('espejo') || g.some(x => DADOS[x.tipo].poder === 'ladron' || DADOS[x.tipo].poder === 'fuego');
    const gasto = g.reduce((s, x) => s + (valorDe(x.cara) || (x.cara === 'estrella' ? 8 : x.cara === 'escudo' ? 5 : 2)), 0);
    const flojos = g.reduce((s, x) => s + (esNumero(x.cara) ? Math.max(0, x.media - valorDe(x.cara)) : 0), 0);
    let cu = conPoder ? null : cuentaDeJugada(paraReglas(g), con);
    // un trébol relanza los flojos: lo que saldrá, más o menos
    const alza = caras.includes('trebol') ? g.reduce((s, x) => s + (x.cara !== 'nada' && esFloja(x.cara, !!mios.pan) ? Math.max(0, x.media - (valorDe(x.cara) || 0)) : 0), 0) : 0;
    for (const i of enPie) {
      let rotas = 0, valor = 0, dano = 0, frena = false, limpia = false, marcada = false;
      if (conPoder) {                                               // con poderes: se prueba en una copia de su mesa
        const copia = structuredClone(t), antes = vals[i];
        cu = cuentaDeJugada(paraReglas(g), { ...con, copia: masAltoDeGrupo(copia, i) });
        const res = asaltar(copia, i, cu, k => ({ cuenta: { total: k * regalo, monedas: 0, calaveras: 0, poderes: [], escudos: 0 } }));
        rotas = res.rotas.length; valor = res.rotas.reduce((s, j) => s + vals[j], 0); frena = res.frena; limpia = res.limpia && !res.segunda;
        marcada = !!t.plan && t.plan.que === 'refuerzo' && res.rotas.includes(t.plan.grupo);
        if (!rotas) dano = antes - valeGrupo(copia, i);
      } else {                                                      // sin poderes: la cadena es pura aritmética
        let F = cu.total + alza * cu.veces, j = i;
        const caidas = [];
        while (j >= 0 && F >= vals[j]) {
          F -= vals[j]; valor += vals[j]; caidas.push(j); rotas++;
          let k = j; j = -1;
          for (let s = 1; s < t.grupos.length; s++) { const q = (k + s) % t.grupos.length; if (!t.grupos[q].rota && !caidas.includes(q)) { j = q; break; } }
          F += regaloDe(rotas) * regalo;
        }
        frena = cu.escudos > 0; limpia = rotas === enPie.length && !t.segunda;
        marcada = !!t.plan && t.plan.que === 'refuerzo' && caidas.includes(t.plan.grupo);
      }
      let nota;
      if (rotas) nota = rotas * 1000 + valor + (limpia ? 5000 : 0) + (marcada ? 14 : 0) + (frena && !limpia ? 12 : 0) + cu.monedas * 3 - gasto * 0.45;
      else nota = dano * 2 + flojos * 1.2 - gasto * 0.25 + (frena ? 12 : 0);      // no rompe nada: al menos que haga daño o que se lleve los dados flojos
      if (!mejor || nota > mejor.nota) mejor = { nota, dados: [...g], objetivo: i, rotas, valor };
    }
  }
  return mejor;
}

// Una ronda entera. c: lo que lleva el jugador. n: la ronda (el nivel de la rival). o: { jugador, combina }.
function ronda(c, n, r, o = {}) {
  const nivel = nivelDe(n), traen = objetosDeNivel(nivel, r), suyos = Object.fromEntries(traen.map(x => [x, true]));
  const t = tableroDe(nivel, r, traen), mios = Object.fromEntries(c.objetos.map(x => [x, true]));
  const cara = d => d.caras[Math.floor(r() * d.caras.length)];
  const nuevo = d => ({ d, tipo: tipoDe(d), cara: null, menos: 0, candado: false, media: mediaDe(d) });
  let saco = mezclar(c.dados.map(nuevo), r), mano = [], usados = [];
  const llega = x => { x.cara = cara(x.d); x.menos = 0; x.candado = false; mano.push(x); };
  const llenar = () => { saco = mezclar([...saco, ...usados.filter(x => !x.prestado)], r); usados = []; while (mano.length < MANO && saco.length) llega(saco.shift()); };
  const e = { turnos: jugadasDe(c), giros: c.giros, descartes: c.descartes, jugadas: 0, monedas: 0, mochi: !!mios.mochi, extintor: !!mios.extintor, resta: 0, pendientes: [],
    fuerzas: [], rotas: 0, combos: 0, fallos: 0, refuerzos: 0, negativos: 0, parados: 0, fusiones: 0, regalos: 0 };
  const cabeza = o.jugador !== 'automatico', combina = o.combina || 'siempre', porJugada = RESPUESTA * (suyos.control ? 2 : 1), valores0 = gruposEnPie(t).map(i => valeGrupo(t, i));
  let gano = false;
  while (e.turnos > 0 && !gano) {
    llenar();
    // los dados negativos que lanzó después de mi jugada anterior caen ahora sobre mi mano
    for (const neg of e.pendientes) {
      const res = negativoEnMano(mano.map(x => ({ tipo: x.tipo, cara: x.cara, candado: x.candado })), neg, r);
      e.negativos++;
      if (res.escudo !== undefined) { usados.push(mano.splice(res.escudo, 1)[0]); e.parados++; }
      else if (res.que === 'resta') e.resta += res.n;
      else if (res.nada) continue;
      else if (res.que === 'candado') mano[res.dado].candado = true;
      else if (res.que === 'bajar') mano[res.dado].cara = res.cara;
      else if (res.que === 'fuera') usados.push(mano.splice(res.dado, 1)[0]);
    }
    e.pendientes = [];
    for (const x of mano) x.menos = 0;
    if (suyos.mando) { const nu = mano.filter(x => esNumero(x.cara)), entre = nu.length ? nu : mano; if (entre.length) entre[Math.floor(r() * entre.length)].menos = 1; }
    t.plan = planDe(nivel, t, r);
    const regalo = media([...saco, ...usados].map(x => x.media)) || media(mano.map(x => x.media)) * 0.9;      // lo que vale, de media, un dado de regalo
    let elegida;
    if (cabeza) {
      // la Señorita mochi, una vez por ronda: da su peor dado y se lleva los dos mejores de la rival que pueda
      if (e.mochi) {
        const suyosEnPie = t.grupos.flatMap((g, i) => g.dados.map((d, k) => ({ d, c: [i, k] }))).filter(x => typeof x.d.vale === 'number' && sePuedeCambiar(t, x.c)).sort((a, b) => b.d.vale - a.d.vale);
        const peor = [...mano].filter(x => !x.candado).sort((a, b) => (valorDe(a.cara) || 0) - (valorDe(b.cara) || 0))[0];
        if (suyosEnPie.length >= 2 && peor) {
          const res = cambiar(t, { base: peor.d.base, caras: peor.d.caras, cara: peor.cara }, [suyosEnPie[0].c, suyosEnPie[1].c]);
          if (res) e.mochi = false;
          if (res && !res.parado) { mano.splice(mano.indexOf(peor), 1); usados.push(peor); for (const d of res.llegan) { const x = nuevo({ base: d.base, caras: d.caras }); x.cara = d.cara; x.prestado = true; mano.push(x); } }
        }
      }
      elegida = mejorJugada(mano, t, e, c, mios, regalo);
      // COMBINAR (una vez por jugada): de cada tamaño, prueba a fundir los dos dados que menos valen ahora
      if (combina !== 'nunca' && c.dados.length > (o.minDados || MANO)) {
        let mejorF = null;
        for (let talla = 0; talla < TALLAS.length - 1; talla++) {
          const de = mano.filter(x => !x.prestado && tallaDe(x.d) === talla).sort((a, b) => (valorDe(a.cara) || 0) - (valorDe(b.cara) || 0));
          if (de.length < 2) continue;
          const [a, b] = de, f = { base: DADOS[a.d.base].palo + TALLAS[talla + 1].lados };
          // cómo quedaría la mano: sin esos dos y con el nuevo, que llega mostrando su cara más alta
          const prueba = mano.filter(x => x !== a && x !== b), caras = [...DADOS[f.base].caras];
          prueba.push({ d: { base: f.base, caras }, tipo: f.base, cara: caraAlta(caras), menos: 0, candado: false, media: media(caras.map(x => valorDe(x) || 0)), prueba: true });
          const j = mejorJugada(prueba, t, e, c, mios, regalo);
          if (!mejorF || j.nota > mejorF.j.nota) mejorF = { a, b, j };
        }
        if (mejorF && (combina === 'siempre' || mejorF.j.nota > elegida.nota + (combina === 'mejora' ? 0 : 50))) {
          const { a, b } = mejorF, d = combinar(c, a.d.k, b.d.k);
          mano.splice(mano.indexOf(a), 1); mano.splice(mano.indexOf(b), 1);
          const x = nuevo(d); x.cara = caraAlta(d.caras); mano.push(x); e.fusiones++;
          elegida = mejorJugada(mano, t, e, c, mios, regalo);
        }
      }
      // GIRAR o DESCARTAR los dados flojos que no entran en la jugada: si la jugada no rompe nada, siempre que pueda;
      // si ya rompe algo, solo cuando le sobran cambios para las jugadas que quedan
      for (let i = 0; i < 6; i++) {
        const flojos = mano.filter(x => !elegida.dados.includes(x) && esNumero(x.cara) && valorDe(x.cara) < x.media && !x.prestado);
        const hace = !elegida.rotas ? flojos.length >= 1 : flojos.length >= 2 && e.giros + e.descartes > e.turnos;
        if (!hace) break;
        if (e.giros > 0) { e.giros--; for (const x of flojos) x.cara = cara(x.d); }
        else if (e.descartes > 0 && saco.length) { e.descartes--; const k = Math.min(flojos.length, saco.length); for (const x of flojos.slice(0, k)) { mano.splice(mano.indexOf(x), 1); usados.push(x); } for (let q = 0; q < k && saco.length; q++) llega(saco.shift()); }
        else break;
        elegida = mejorJugada(mano, t, e, c, mios, regalo);
      }
    } else {
      // en automático (quien juega sin pensar mucho): si tiene 3 o más dados flojos (1 y 2) y le queda un giro o un
      // descarte, los cambia; después lanza sus 5 dados más altos contra la combinación que menos vale. No combina.
      for (let i = 0; i < 4; i++) {
        const flojos = mano.filter(x => esNumero(x.cara) && valorDe(x.cara) <= 2 && x.media > valorDe(x.cara));
        if (flojos.length < 3) break;
        if (e.giros > 0) { e.giros--; for (const x of flojos) x.cara = cara(x.d); }
        else if (e.descartes > 0 && saco.length) { e.descartes--; const k = Math.min(flojos.length, saco.length); for (const x of flojos.slice(0, k)) { mano.splice(mano.indexOf(x), 1); usados.push(x); } for (let q = 0; q < k && saco.length; q++) llega(saco.shift()); }
        else break;
      }
      const g = mano.filter(x => !x.candado).sort((a, b) => (valorDe(b.cara) || 0) - (valorDe(a.cara) || 0)).slice(0, MAX_TIRO);
      elegida = { dados: g, objetivo: gruposEnPie(t).reduce((m, i) => (m < 0 || valeGrupo(t, i) < valeGrupo(t, m) ? i : m), -1) };
    }
    const g = elegida.dados, objetivo = elegida.objetivo;
    // lanza: el trébol relanza los dados flojos; después, la cuenta y el asalto (con sus dados de regalo, que salen del saco)
    const tirados = paraReglas(g);
    for (const i of aRelanzar(tirados.map(d => d.cara), !!mios.pan)) tirados[i].cara = cara(g[i].d);
    const cu = cuentaDeJugada(tirados, { objetos: c.objetos, copia: masAltoDeGrupo(t, objetivo), primera: e.jugadas === 0, resta: e.resta });
    for (const x of g) { mano.splice(mano.indexOf(x), 1); usados.push(x); }
    const res = asaltar(t, objetivo, cu, (k, j, copia) => {
      const dados = [];
      for (let q = 0; q < k; q++) {
        if (!saco.length) { saco = mezclar(usados.filter(x => !x.prestado && !dados.includes(x)), r); usados = usados.filter(x => x.prestado || dados.includes(x)); }
        if (!saco.length) break;
        const x = saco.shift(); x.cara = cara(x.d); x.menos = 0; dados.push(x); usados.push(x);
      }
      if (!dados.length) return null;
      const tr = paraReglas(dados);
      for (const i of aRelanzar(tr.map(d => d.cara), !!mios.pan)) tr[i].cara = cara(dados[i].d);
      e.regalos += dados.length;
      return { cuenta: cuentaDeJugada(tr, { objetos: c.objetos, copia, regalo: true }) };
    });
    e.fuerzas.push(cu.total); e.jugadas++; e.turnos--; e.resta = 0; e.giros += res.giros; e.monedas += res.monedas;
    for (const x of mano) x.candado = false;                           // el candado dura una jugada
    e.rotas += res.rotas.length; e.combos += res.combos; if (!res.rotas.length) e.fallos++;
    if (res.limpia) {
      if (res.segunda) ponerGrupo(t, otroGrupo(nivel, r)); else { gano = true; break; }
    }
    if (e.turnos <= 0) break;
    // la rival juega: refuerza la combinación marcada (si sigue en pie) o lanza sus dados negativos
    if (!res.frena) {
      if (t.plan && t.plan.que === 'refuerzo' && t.grupos[t.plan.grupo].rota) { /* llegué antes: no refuerza */ }
      else if (e.extintor) e.extintor = false;
      else if (t.plan && t.plan.que === 'refuerzo') { reforzar(t, t.plan.grupo, refuerzoDe(nivel, r, porJugada)); e.refuerzos++; }
      else if (t.plan) e.pendientes = Array.from({ length: porJugada }, () => tirarNegativo(nivel, r));
    }
  }
  return { gano, sobran: e.turnos, jugadas: e.jugadas, monedas: e.monedas, fuerza: media(e.fuerzas), rotas: e.rotas, combos: e.combos, fallos: e.fallos, refuerzos: e.refuerzos, negativos: e.negativos, parados: e.parados,
    fusiones: e.fusiones, regalos: e.regalos, grupo: media(valores0), quedan: gruposEnPie(t).length };
}

// ---------------------------------------------------------------- las maneras de comprar
// Cuánto aprecia cada cosa quien compra con sentido (más alto, antes la compra). Los dados normales, según cuántos
// dados le quedan: con pocos, los necesita para llenar la mano y para combinar.
const APRECIO = {
  'objeto-calculabot': 100, 'objeto-despertador': 60, 'objeto-mochi': 50, 'objeto-sol': 42, 'objeto-luna': 42, 'objeto-rey': 30, 'objeto-reloj': 45, 'objeto-galletas': 26, 'objeto-extintor': 15,
  'objeto-par': 34, 'objeto-trio': 34, 'objeto-pan': 18, 'objeto-jarra': 30, 'objeto-membresia': 28, 'objeto-trebol': 30,
  'cara-estrella': 30, 'cara-comodin': 18, 'cara-calavera': 10, 'cara-escudo': 10, 'cara-trebol': 4,
  'dado-dulce': 20, 'dado-doble': 14, 'dado-picante': 14, 'dado-ladron': 12, 'dado-espejo': 16, 'dado-critico': 12, 'dado-fuego': 8,
  tijera: 0, giro: 22, descarte: 18,
};
const aprecioDe = (c, id, soloDados = false) => {
  const a = TIENDA[id];
  if (a.clase === 'normal') { const faltan = Math.max(0, (soloDados ? 13 : 11) - c.dados.length); return (faltan ? 16 + faltan * 9 : 5) * [1, 2.1, 4.4][DADOS[a.dado].talla]; }
  return soloDados ? 0 : APRECIO[id] || 0;
};
const ORDEN = {
  'no compra nada': null,
  'compra con sentido': (c, id) => aprecioDe(c, id),
  'solo dados normales': (c, id) => aprecioDe(c, id, true),
  'con sentido, sin objetos': (c, id) => (id.startsWith('objeto-') ? 0 : aprecioDe(c, id)),
  'con sentido, sin dados': (c, id) => (TIENDA[id].clase === 'normal' ? 0 : aprecioDe(c, id)),
};
// Sobre qué dado propio se usa un artículo que lo pide: la cara, en uno de sus dados más grandes; la tijera quita el peor.
function elDado(c, id, r) {
  const o = objetivos(c, id);
  if (!o) return null;
  const mios = c.dados.filter(d => o.includes(d.k)).sort((a, b) => mediaDe(b) - mediaDe(a));
  return (id === 'tijera' ? mios[mios.length - 1] : mios[Math.floor(r() * Math.min(3, mios.length))]).k;
}
function irDeCompras(c, politica, r) {
  const aprecio = ORDEN[politica];
  if (politica !== 'compra al azar' && !aprecio) return;
  let cambios = 0;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const o = ofertasDeTienda(c, r);
    if (politica === 'compra al azar') {
      for (const id of mezclar([...o], r)) if (puedeComprar(c, id) && r() < 0.8 && (id !== 'tijera' || c.dados.length > MANO + 1)) comprar(c, id, elDado(c, id, r));
    } else {
      const tarde = c.ronda >= 8, vale = id => aprecio(c, id) * (tarde && ['objeto-jarra', 'objeto-membresia', 'objeto-trebol'].includes(id) ? 0.2 : 1);
      for (const id of [...o].sort((a, b) => vale(b) / precioDe(c, b) - vale(a) / precioDe(c, a))) {
        if (!(vale(id) > 0) || !puedeComprar(c, id)) continue;
        comprar(c, id, elDado(c, id, r));
      }
    }
    if (c.monedas >= OTRAS_OFERTAS + 3 && cambios < 2) { c.monedas -= OTRAS_OFERTAS; cambios++; } else return;
  }
}
const POLITICAS = ['no compra nada', 'compra al azar', ...Object.keys(ORDEN).slice(1)].filter(p => !args.politica || p.includes(args.politica));
const JUGADORES = (args.jugador ? [args.jugador] : ['automatico', 'cabeza']);
const COMBINAR = ['nunca', 'mejora', 'siempre'].filter(p => !args.combina || p.includes(args.combina));
const dadosDe = c => TALLAS.map((t, i) => c.dados.filter(d => tallaDe(d) === i).length).join('/') + '+' + c.dados.filter(d => tallaDe(d) < 0).length;

// ---------------------------------------------------------------- los modos
if (modo === 'tableros') {
  console.log(`LO QUE PONE LA RIVAL · ${N} tableros por nivel`);
  NIVELES.forEach((_, i) => {
    const n = nivelDe(i + 1), r = azarDe(100 + i), ts = Array.from({ length: N }, () => { const o = objetosDeNivel(n, r); return tableroDe(n, r, o); }), tot = ts.map(t => gruposEnPie(t).reduce((s, g) => s + valeGrupo(t, g), 0));
    const vals = ts.flatMap(t => gruposEnPie(t).map(g => valeGrupo(t, g))), combos = media(ts.map(t => t.grupos.filter(g => cuentaDeGrupo(g, t).bono > 0).length));
    const fuera = tot.filter(x => x < n.total[0] || x > n.total[1]).length, extra = media(Array.from({ length: N }, () => refuerzoDe(n, r)[0].vale));
    const escudos = media(ts.map(t => t.grupos.filter(g => g.dados.some(d => d.cara === 'escudo')).length)), estrellas = media(ts.map(t => t.grupos.filter(g => g.dados.some(d => d.cara === 'estrella')).length));
    console.log(`  ronda ${String(i + 1).padStart(2)} · ${n.grupos} combinaciones de ${n.dados.join('–')} dados · entre todas ${media(tot).toFixed(0).padStart(3)} (de ${pct(tot, 0.1)} a ${pct(tot, 0.9)}) · cada una ${media(vals).toFixed(0)} (de ${pct(vals, 0.1)} a ${pct(vals, 0.9)}) · ${combos.toFixed(1)} con combo, ${estrellas.toFixed(1)} con estrella, ${escudos.toFixed(1)} con escudo · refuerza con ${extra.toFixed(1)} · negativos ${n.negativo} de 10 · fuera del total: ${fuera} · objetos: ${n.fijos.join(', ') || '–'}${n.alAzar ? ` + ${n.alAzar} al azar` : ''}`);
  });
} else if (modo === 'combos') {
  console.log(`LA MEJOR JUGADA DE UNA MANO DE ${MANO} · ${N} manos por fila · sin girar ni descartar`);
  const PALOS = ['picas', 'corazones', 'diamantes', 'treboles'], r = azarDe(7);
  for (const [nombre, tallas] of [['12 de 4', Array(12).fill(0)], ['8 de 4 y 2 de 6', [...Array(8).fill(0), 1, 1]], ['4 de 4 y 4 de 6', [0, 0, 0, 0, 1, 1, 1, 1]], ['8 de 6', Array(8).fill(1)], ['4 de 6 y 4 de 8', [1, 1, 1, 1, 2, 2, 2, 2]], ['8 de 8', Array(8).fill(2)], ['6 de 8 y 2 de 20', [2, 2, 2, 2, 2, 2, 3, 3]], ['8 de 20', Array(8).fill(3)]]) {
    const veces = {}, tot = [];
    for (let p = 0; p < N; p++) {
      const saco = mezclar(tallas.map((t, i) => PALOS[i % 4] + TALLAS[t].lados), r).slice(0, MANO), mano = saco.map(tipo => ({ tipo, cara: DADOS[tipo].caras[Math.floor(r() * DADOS[tipo].caras.length)], menos: 0 }));
      let mejor = null;
      for (let m = 1; m < (1 << mano.length); m++) { const g = mano.filter((_, i) => m & (1 << i)); if (g.length > MAX_TIRO) continue; const cu = cuentaDeJugada(g, { objetos: [] }); if (!mejor || cu.total > mejor.total) mejor = cu; }
      tot.push(mejor.total); const id = mejor.jugada ? mejor.jugada.id : 'nada'; veces[id] = (veces[id] || 0) + 1;
    }
    console.log(`  ${nombre.padEnd(18)} vale ${media(tot).toFixed(1).padStart(5)} (de ${pct(tot, 0.1)} a ${pct(tot, 0.9)}) · ${Object.entries(veces).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / N).toFixed(0)} %`).join(' · ')}`);
  }
} else if (modo === 'articulos') {
  const n = +args.nivel || 3;
  console.log(`LO QUE AYUDA CADA COSA DE LA TIENDA · ${N} rondas por fila · con cabeza, con los dados del principio y contra la rival de la ronda ${n}`);
  const base = () => { const c = nuevaCorrida(); c.monedas = 999; return c; };
  const medir = arma => { const f = [], gana = [], rot = []; for (let p = 0; p < N; p++) { const c = base(); arma(c, azarDe(31 * p + 5)); const x = ronda(c, n, azarDe(31 * p + 6), { jugador: 'cabeza', combina: 'nunca' }); f.push(x.fuerza); rot.push(x.rotas); gana.push(x.gano ? 1 : 0); } return [media(f), 100 * media(gana), media(rot)]; };
  const [b, g, q] = medir(() => {});
  console.log(`  ${'nada (los 12 dados de 4)'.padEnd(26)} jugada ${b.toFixed(1).padStart(6)} · rompe ${q.toFixed(1)} · gana ${g.toFixed(0)} de cada 100 rondas`);
  for (const id of Object.keys(TIENDA)) {
    if (id.startsWith('normal-') && !id.startsWith('normal-picas')) continue;
    const [v, w, z] = medir((c, r) => comprar(c, id, elDado(c, id, r)));
    const [v4, w4] = TIENDA[id].clase === 'objeto' ? [v, w] : medir((c, r) => { for (let i = 0; i < 4; i++) comprar(c, id, elDado(c, id, r)); });
    console.log(`  ${id.padEnd(26)} jugada ${((v - b >= 0 ? '+' : '') + (v - b).toFixed(1)).padStart(6)} · rompe ${z.toFixed(1)} · gana ${w.toFixed(0).padStart(3)}${TIENDA[id].clase === 'objeto' ? '' : ` · cuatro veces: ${(v4 - b >= 0 ? '+' : '') + (v4 - b).toFixed(1)} (gana ${w4.toFixed(0)})`} · cuesta ${TIENDA[id].precio}`);
  }
} else {
  const soloFuerza = modo === 'jugadas';
  console.log(soloFuerza ? `LO QUE VALE UNA JUGADA EN CADA RONDA · ${N} partidas por fila · pasa siempre de ronda (aunque no rompa todo)` : `LA PARTIDA DE 10 RONDAS · ${N} partidas por fila · margen de error: ±${Math.round(100 / Math.sqrt(N))} puntos${ESCALA !== 1 ? ` · lo que pone la rival, ×${ESCALA}` : ''}`);
  if (!soloFuerza) console.log('Cada fila: de cada 100 partidas, cuántas GANAN las 10 rondas · hasta qué ronda llegan · de cada 100 que juegan cada ronda, cuántas la ganan · jugadas que sobran · combos y fallos por ronda · sus dados al final (de 4/6/8/20+especiales)');
  for (const jugador of JUGADORES) {
    console.log(`\n${jugador === 'cabeza' ? 'CON CABEZA' : 'EN AUTOMÁTICO'}`);
    for (const politica of POLITICAS) for (const combina of (jugador === 'cabeza' ? COMBINAR : ['nunca'])) {
      let ganadas = 0; const llega = [], juegan = Array(RONDAS).fill(0), ganan = Array(RONDAS).fill(0), sobran = [], monedas = [], combos = [], fallos = [], fusiones = [], fuerza = Array.from({ length: RONDAS }, () => []), grupo = Array.from({ length: RONDAS }, () => []), dados = [], parados = [], negativos = [], regalos = [];
      for (let p = 0; p < N; p++) {
        const r = azarDe((+args.semilla || 1) * 104729 + p), c = nuevaCorrida();
        let ro = 1, junta = 0;
        for (; ro <= RONDAS; ro++) {
          const x = ronda(c, ro, r, { jugador, combina, minDados: +args.minDados || 0 });
          juegan[ro - 1]++; fuerza[ro - 1].push(x.fuerza); grupo[ro - 1].push(x.grupo); combos.push(x.combos); fallos.push(x.fallos); fusiones.push(x.fusiones); parados.push(x.parados); negativos.push(x.negativos); regalos.push(x.regalos);
          if (!x.gano && !soloFuerza) break;
          if (x.gano) { ganan[ro - 1]++; sobran.push(x.sobran); }
          const cobra = premioDeRonda(x.gano ? x.sobran : 0, c) + x.monedas; c.monedas += cobra; junta += cobra; c.ronda++;
          if (ro < RONDAS) irDeCompras(c, politica, r);
        }
        if (ro > RONDAS) ganadas++;
        llega.push(Math.min(ro, RONDAS)); monedas.push(junta / Math.max(1, Math.min(ro, RONDAS) - 1)); dados.push(c);
      }
      const nombre = `${politica}${jugador === 'cabeza' ? ` · combina: ${combina}` : ''}`.padEnd(46);
      if (args.detalle) {                                             // con qué termina: sus objetos y las caras de habilidad de sus dados
        const veces = {}; for (const c of dados) { for (const o of c.objetos) veces[o] = (veces[o] || 0) + 1; for (const d of c.dados) for (const x of d.caras) if (!esNumero(x) && tallaDe(d) >= 0) veces['cara ' + x] = (veces['cara ' + x] || 0) + 1; for (const d of c.dados) if (tallaDe(d) < 0) veces['dado ' + d.base] = (veces['dado ' + d.base] || 0) + 1; }
        console.log('     termina con: ' + Object.entries(veces).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / dados.length).toFixed(2)}`).join(' · '));
      }
      if (soloFuerza) console.log(`  ${nombre} jugada/combinación: ${fuerza.map((a, i) => `${media(a).toFixed(0)}/${media(grupo[i]).toFixed(0)}`).join('  ')} · dados al final ${TALLAS.map((t, i) => media(dados.map(c => c.dados.filter(d => tallaDe(d) === i).length)).toFixed(1)).join('/')}`);
      else console.log(`  ${nombre} gana ${String(Math.round(100 * ganadas / N)).padStart(3)} · llega a la ronda ${media(llega).toFixed(1).padStart(4)} · gana cada ronda: ${juegan.map((j, i) => (j ? String(Math.round(100 * ganan[i] / j)).padStart(3) : '  –')).join(' ')} · sobran ${media(sobran).toFixed(1)} · ${media(combos).toFixed(1)} combos, ${media(regalos).toFixed(1)} dados de regalo y ${media(fallos).toFixed(1)} fallos por ronda · ${media(fusiones).toFixed(1)} fusiones · negativos ${media(negativos).toFixed(1)} (parados ${media(parados).toFixed(1)}) · ${media(monedas).toFixed(1)} monedas · dados ${TALLAS.map((t, i) => media(dados.map(c => c.dados.filter(d => tallaDe(d) === i).length)).toFixed(1)).join('/')}+${media(dados.map(c => c.dados.filter(d => tallaDe(d) < 0).length)).toFixed(1)}`);
    }
  }
}
