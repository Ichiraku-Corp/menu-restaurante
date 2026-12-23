// Laboratorio de reglas: robots que juegan miles de partidas, sin dibujar nada, con las reglas de hoy y con propuestas nuevas.
// Sirve para comparar reglas ANTES de programarlas en el juego: cuánto pesa pensar frente a la suerte, cuánto dura una
// partida, cuántas acaban en empate y cuántas decisiones de verdad toma el jugador.
//
// Tres robots:
//   · «azar»    hace cualquier jugada permitida, sin mirar.
//   · «sencillo» sigue una regla de sentido común (la que usaría alguien que juega por primera vez con atención).
//   · «pensador» prueba cada jugada posible imaginando cómo seguiría la partida muchas veces, y elige la que más gana.
//                No ve lo que el rival tiene oculto: se lo imagina al azar.
//
// uso: node laboratorio-de-reglas.mjs [partidas=400] [imaginaciones=10] [reglas separadas por coma]
// Las reglas que se comparan en la página de propuestas: hoy, repartoBono (A), farol (B) y choque (C). Las demás son
// variantes que se probaron y se descartaron (están al final, en REGLAS).
import { contar } from '../web/js/reglas.js';

// ------------------------------------------------------------------ dados y azar
const CARAS = {
  d6: [1, 2, 3, 4, 5, 6], calavera: [1, 'calavera', 3, 2, 2, 3, 'calavera', 1], moneda: ['estrella', 'nada', 'estrella', 'nada', 'estrella', 'nada'],
  trebol: ['trebol', 'trebol', 3, 6, 4, 5], escudo: ['escudo', 'nada', 'escudo', 'nada', 'escudo', 'nada'],
};
const SACO = ['d6', 'd6', 'd6', 'd6', 'd6', 'd6', 'calavera', 'calavera', 'moneda', 'trebol', 'escudo', 'escudo'];      // el saco de prueba de hoy: 12 dados
const VIDA = 5, MANO = 5;
function azarDe(semilla) { let a = semilla >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const tirar = (t, r) => CARAS[t][Math.floor(r() * CARAS[t].length)];
const barajar = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const num = c => typeof c === 'number';
const malos = mano => mano.map((d, i) => (d.c === 'nada' || (num(d.c) && d.c <= 2) ? i : -1)).filter(i => i >= 0);      // los dados que cualquiera querría cambiar
const copia = e => JSON.parse(JSON.stringify(e));
function grupos(n, max) {                       // todos los grupos de 1 a «max» dados de una mano de n
  const todos = [];
  for (let m = 1; m < (1 << n); m++) { const g = []; for (let i = 0; i < n; i++) if (m & (1 << i)) g.push(i); if (g.length <= max) todos.push(g); }
  return todos;
}

// ------------------------------------------------------------------ 1. EL DUELO: atacar y responder (las reglas de hoy y su versión mejorada)
// Con todo apagado son las reglas de hoy. Las opciones encienden los cambios de la propuesta «Duelo con iniciativa».
function duelo(o = {}) {
  o = { nombre: 'Hoy', oculto: false, aguantar: false, margen: 0, iniciativa: false, reciclar: false, sacar: true, extra: true, max: 3, ...o };
  const total = (mano, g) => contar(g.map(i => mano[i].c)).total;
  const robar = (p, r) => {
    while (p.mano.length < MANO) {
      if (!p.saco.length) { if (!o.reciclar || !p.usados.length) break; p.saco = barajar(p.usados, r); p.usados = []; }
      const t = p.saco.pop(); p.mano.push({ t, c: tirar(t, r) });
    }
  };
  const lanzar = (p, g, r) => {                  // saca esos dados de la mano y los cuenta (el trébol relanza los 1 y 2)
    const dados = g.map(i => p.mano[i]);
    p.mano = p.mano.filter((_, i) => !g.includes(i)); p.usados.push(...dados.map(d => d.t));
    let caras = dados.map(d => d.c);
    if (caras.includes('trebol')) caras = caras.map((c, i) => (c === 1 || c === 2 ? tirar(dados[i].t, r) : c));
    const c = contar(caras); p.esc += c.escudos;
    return { total: c.total, calavera: c.calavera, n: g.length };
  };
  const golpe = (e, pierde, cuanto) => { const p = e.j[pierde]; if (p.esc > 0) p.esc--; else p.vida -= cuanto; };
  const cerrar = (e, gana, r) => {               // termina el choque: roban (si toca) y pasa el turno
    if (o.reciclar) for (const p of e.j) robar(p, r);
    e.ataca = o.iniciativa && gana !== null ? gana : 1 - e.ataca;
    e.fase = 'ataque'; e.turno++; e.yaDesc = false; e.at = null; e.pend = null;
  };
  return {
    nombre: o.nombre,
    nuevo(r) {
      const e = { j: [0, 1].map(() => ({ vida: VIDA, mano: [], saco: barajar([...SACO], r), usados: [], desc: 4, esc: 0 })), ataca: 0, fase: 'ataque', turno: 1, yaDesc: false, at: null, pend: null, choques: 0,
        cuenta: [0, 1].map(() => ({ ataques: 0, dadosAtaque: 0, sacas: 0, respuestas: 0, dadosRespuesta: 0, aguanta: 0 })) };
      for (const p of e.j) robar(p, r);
      return e;
    },
    quien: e => (e.fase === 'respuesta' ? 1 - e.ataca : e.ataca),
    movimientos(e) {
      const p = e.j[this.quien(e)], m = [];
      if (e.fase === 'extra') return [{ k: 'no' }, ...p.mano.map((d, i) => (d.c === 'calavera' || d.c === 'escudo' ? { k: 'extra', i } : null)).filter(Boolean)];
      if (!p.mano.length) return e.fase === 'ataque' ? [o.sacar && p.saco.length ? { k: 'saca' } : { k: 'pasa' }] : [{ k: 'tira', d: [] }];
      for (const d of grupos(p.mano.length, o.max)) m.push({ k: 'tira', d });
      if (e.fase === 'ataque' && o.sacar && p.mano.length < MANO && p.saco.length) m.push({ k: 'saca' });
      if (e.fase === 'respuesta' && o.aguantar) m.push({ k: 'aguanta' });
      if (p.desc > 0 && !e.yaDesc && malos(p.mano).length) m.push({ k: 'desc', d: malos(p.mano) });
      return m;
    },
    aplicar(e, m, r) {
      const q = this.quien(e), p = e.j[q];
      if (m.k === 'desc') { for (const i of m.d) p.mano[i].c = tirar(p.mano[i].t, r); p.desc--; e.yaDesc = true; return; }
      if (m.k === 'saca') { e.cuenta[q].sacas++; robar(p, r); return cerrar(e, null, r); }
      if (m.k === 'pasa') return cerrar(e, null, r);
      if (e.fase === 'ataque') { e.cuenta[q].ataques++; e.cuenta[q].dadosAtaque += m.d.length; e.at = lanzar(p, m.d, r); e.fase = 'respuesta'; e.yaDesc = false; return; }
      if (e.fase === 'respuesta') {
        e.choques++; e.cuenta[q].respuestas++; e.cuenta[q].dadosRespuesta += m.k === 'aguanta' ? 0 : m.d.length; if (m.k === 'aguanta') e.cuenta[q].aguanta++;
        const a = e.at, d = m.k === 'aguanta' ? { total: -1, calavera: false, n: 0 } : lanzar(p, m.d, r);
        if (a.total === d.total) return cerrar(e, null, r);
        const gana = a.total > d.total ? e.ataca : 1 - e.ataca, g = gana === e.ataca ? a : d, dif = Math.abs(a.total - d.total);
        let cuanto = 1 + (g.calavera ? 1 : 0) + (o.margen && m.k !== 'aguanta' && dif >= o.margen ? 1 : 0);
        const at = e.j[e.ataca], mortal = !e.j[1 - gana].esc && e.j[1 - gana].vida - cuanto <= 0;
        if (o.extra && gana === e.ataca && !mortal && at.mano.some(x => x.c === 'calavera' || x.c === 'escudo')) { e.pend = { gana, cuanto }; e.fase = 'extra'; return; }
        golpe(e, 1 - gana, cuanto); return cerrar(e, gana, r);
      }
      // el dado extra de quien atacaba y ganó
      let { gana, cuanto } = e.pend;
      if (m.k === 'extra') { const d = p.mano.splice(m.i, 1)[0]; p.usados.push(d.t); if (d.c === 'calavera') cuanto = Math.max(cuanto, 2); else p.esc++; }
      golpe(e, 1 - gana, cuanto); cerrar(e, gana, r);
    },
    fin(e) {
      const [a, b] = e.j, porVida = () => ({ ganador: a.vida > b.vida ? 0 : b.vida > a.vida ? 1 : -1 });
      if (a.vida <= 0 || b.vida <= 0) return { ganador: a.vida <= 0 ? 1 : 0, como: 'vida' };
      if (e.turno > 70) return { ...porVida(), como: 'tiempo' };
      if (!o.reciclar && e.fase === 'ataque' && e.j.every(p => !p.mano.length && !p.saco.length)) return { ...porVida(), como: 'sin dados' };
      return null;
    },
    ocultar(e, yo, r) { if (o.oculto) for (const d of e.j[1 - yo].mano) d.c = tirar(d.t, r); },
    marca: e => e.turno, horizonte: o.reciclar ? 6 : null,       // el pensador imagina hasta el final (o 6 turnos, si los dados vuelven)
    valorar(e, yo) { const a = e.j[yo], b = e.j[1 - yo]; return 0.5 + (a.vida - b.vida) / 12 + (a.esc - b.esc) / 30; },
    // El robot sencillo: ataca con su mejor grupo guardando un dado; responde con lo justo para ganar y, si no puede, suelta su peor dado.
    simple(e, movs, r) {
      const q = this.quien(e), p = e.j[q], tiros = movs.filter(m => m.k === 'tira'), desc = movs.find(m => m.k === 'desc');
      if (e.fase === 'extra') return movs[movs.length - 1];
      if (desc && desc.d.length >= 2) return desc;
      if (e.fase === 'ataque') {
        const saca = movs.find(m => m.k === 'saca');
        if (saca && p.mano.length <= 1) return saca;
        const tope = Math.max(1, Math.min(o.max, p.mano.length - 1));
        return tiros.filter(m => m.d.length <= tope).sort((x, y) => total(p.mano, y.d) - total(p.mano, x.d) || x.d.length - y.d.length)[0] || movs[0];
      }
      const ganan = tiros.filter(m => total(p.mano, m.d) > e.at.total).sort((x, y) => x.d.length - y.d.length || total(p.mano, x.d) - total(p.mano, y.d));
      const aguanta = movs.find(m => m.k === 'aguanta');
      if (ganan.length && !(aguanta && ganan[0].d.length >= 3)) return ganan[0];
      if (aguanta) return aguanta;
      return tiros.filter(m => m.d.length === 1).sort((x, y) => (p.mano[x.d[0]].c === 'escudo' ? -9 : total(p.mano, x.d)) - (p.mano[y.d[0]].c === 'escudo' ? -9 : total(p.mano, y.d)))[0] || movs[0];
    },
  };
}

// ------------------------------------------------------------------ 1b. CHOQUE A LA VEZ: los dos eligen a escondidas
// Ya no hay quien ataca y quien responde: cada uno elige en secreto de 1 a «max» dados de su mano y los lanzan a la vez.
// Quien suma más golpea 1 (2 con calavera; 1 más si gana por «margen» o más). Después cada uno roba «roba» dados: lanzar
// muchos gana hoy pero deja la mano corta para mañana. Los dados usados vuelven al saco cuando se vacía.
function choque(o = {}) {
  o = { nombre: 'Choque a la vez', max: 3, roba: 2, margen: 5, ...o };
  const total = (mano, g) => contar(g.map(i => mano[i].c)).total;
  const robar = (p, n, r) => {
    for (let k = 0; k < n && p.mano.length < MANO; k++) {
      if (!p.saco.length) { if (!p.usados.length) break; p.saco = barajar(p.usados, r); p.usados = []; }
      const t = p.saco.pop(); p.mano.push({ t, c: tirar(t, r) });
    }
  };
  const lanzar = (p, g, r) => {
    const dados = g.map(i => p.mano[i]);
    p.mano = p.mano.filter((_, i) => !g.includes(i)); p.usados.push(...dados.map(d => d.t));
    let caras = dados.map(d => d.c);
    if (caras.includes('trebol')) caras = caras.map((c, i) => (c === 1 || c === 2 ? tirar(dados[i].t, r) : c));
    const c = contar(caras); p.esc += c.escudos;
    return { total: c.total, calavera: c.calavera };
  };
  // la jugada de sentido común: sus dos mejores dados, y cada dado de más solo si de verdad suma (un 5, un 6 o hace jugada)
  const elegir = (p, r) => grupos(p.mano.length, o.max).map(g => ({ g, v: total(p.mano, g) - (g.length < 2 && p.mano.length >= 2 ? 99 : 4.5 * Math.max(0, g.length - 2)) + r() * 0.01 })).sort((x, y) => y.v - x.v)[0].g;
  return {
    nombre: o.nombre,
    nuevo(r) {
      const e = { j: [0, 1].map(() => ({ vida: VIDA, mano: [], saco: barajar([...SACO], r), usados: [], desc: 4, esc: 0 })), fase: 0, sel: null, turno: 1, yaDesc: false, choques: 0,
        cuenta: [0, 1].map(() => ({ ataques: 0, dadosAtaque: 0, sacas: 0, respuestas: 0, dadosRespuesta: 0, aguanta: 0 })) };
      for (const p of e.j) robar(p, MANO, r);
      return e;
    },
    quien: e => e.fase,
    movimientos(e) {
      const p = e.j[e.fase], m = grupos(p.mano.length, o.max).map(d => ({ k: 'tira', d }));
      if (!m.length) return [{ k: 'tira', d: [] }];
      if (p.desc > 0 && !e.yaDesc && malos(p.mano).length) m.push({ k: 'desc', d: malos(p.mano) });
      return m;
    },
    aplicar(e, m, r) {
      const q = e.fase, p = e.j[q];
      if (m.k === 'desc') { for (const i of m.d) p.mano[i].c = tirar(p.mano[i].t, r); p.desc--; e.yaDesc = true; return; }
      e.cuenta[q].ataques++; e.cuenta[q].dadosAtaque += m.d.length;
      if (q === 0) { e.sel = m.d; e.fase = 1; e.yaDesc = false; return; }
      const a = lanzar(e.j[0], e.sel, r), b = lanzar(e.j[1], m.d, r);
      if (a.total !== b.total) {
        const gana = a.total > b.total ? 0 : 1, g = gana ? b : a, pierde = e.j[1 - gana];
        const cuanto = 1 + (g.calavera ? 1 : 0) + (o.margen && Math.abs(a.total - b.total) >= o.margen ? 1 : 0);
        if (pierde.esc > 0) pierde.esc--; else pierde.vida -= cuanto;
      }
      for (const x of e.j) robar(x, o.roba, r);
      e.fase = 0; e.sel = null; e.turno++; e.yaDesc = false; e.choques++;
    },
    fin(e) {
      const [a, b] = e.j;
      if (a.vida <= 0 || b.vida <= 0) return { ganador: a.vida > b.vida ? 0 : b.vida > a.vida ? 1 : -1, como: 'vida' };
      if (e.turno > 60) return { ganador: a.vida > b.vida ? 0 : b.vida > a.vida ? 1 : -1, como: 'tiempo' };
      return null;
    },
    // No ve la mano del rival ni lo que ya eligió: se imagina una mano cualquiera y que el rival elige con sentido común.
    ocultar(e, yo, r) { const rival = e.j[1 - yo]; for (const d of rival.mano) d.c = tirar(d.t, r); if (yo === 1 && e.fase === 1) e.sel = rival.mano.length ? elegir(rival, r) : []; },
    marca: e => e.turno, horizonte: 4,
    valorar(e, yo) { const a = e.j[yo], b = e.j[1 - yo]; return 0.5 + (a.vida - b.vida) / 12 + (a.esc - b.esc) / 30 + (a.mano.length - b.mano.length) / 40; },
    simple(e, movs, r) {
      const p = e.j[e.fase], desc = movs.find(m => m.k === 'desc');
      if (desc && desc.d.length >= 2) return desc;
      if (!p.mano.length) return movs[0];
      const g = elegir(p, r);
      return movs.find(m => m.k === 'tira' && m.d.length === g.length && m.d.every((x, i) => x === g[i])) || movs[0];
    },
    // Imo, la rival de nivel 1, tal como elige en el juego (web/js/main.js, «iaElige»): no descarta; 1 de cada 5 veces va con
    // todo, a veces suelta su peor dado o un escudo, a veces juega sin pensar y la mitad de las veces hace lo sensato.
    imo(e, movs, r) {
      const p = e.j[e.fase], tiros = movs.filter(m => m.k === 'tira');
      if (!p.mano.length) return movs[0];
      const x = r(), vale = i => { const c = p.mano[i].c; return num(c) ? c : c === 'escudo' ? 2.5 : c === 'calavera' ? 1 : c === 'nada' ? 0 : 0.5; };
      const es = g => tiros.find(m => m.d.length === g.length && m.d.every((v, i) => v === g[i]));
      if (x < 0.2) { const n = Math.min(o.max, p.mano.length); return tiros.filter(m => m.d.length === n).sort((a, b) => total(p.mano, b.d) - total(p.mano, a.d))[0]; }
      if (x < 0.36) { const i = p.mano.findIndex(d => d.c === 'escudo'); return es([i >= 0 && r() < 0.5 ? i : p.mano.map((_, k) => k).sort((a, b) => vale(a) - vale(b))[0]]); }
      if (x < 0.5) return tiros.filter(m => m.d.length <= 2)[Math.floor(r() * tiros.filter(m => m.d.length <= 2).length)];
      return es(elegir(p, r));
    },
  };
}

// ------------------------------------------------------------------ 2. TRES LÍNEAS: poner dados en tres frentes
// Por turnos, cada jugador pone un dado de su mano en una de las tres líneas. Cuando las tres están llenas se cuentan:
// en cada línea gana quien suma más y golpea 1 de vida. Después se recogen los dados y empieza otra ronda.
// La propuesta («reparto») reparte solo la mano de 5 dados en cada ronda, con un tope de 3 por lado en cada línea.
function lineas(o = {}) {
  // L: dados por lado en cada línea. continuo: cada línea se cuenta en cuanto se llena por los dos lados (si no, se cuentan
  // las tres juntas al llenarse todas: una «ronda»). bonoRonda: en las rondas, quien gana más líneas golpea 1 más.
  // reparto: cada ronda se reparten «reparto» dados (la mano entera, sin robar más) entre las líneas que uno quiera, con
  // un tope de L por línea; una línea donde solo hay dados de un lado la gana ese lado.
  o = { nombre: 'Tres líneas', L: 3, oculto: true, continuo: false, bonoRonda: 0, reparto: 0, ...o };
  const totalLinea = dados => {
    const n = dados.map(d => d.c).filter(num).sort((a, b) => a - b), suma = n.reduce((s, x) => s + x, 0);
    const iguales = Math.max(0, ...n.map(x => n.filter(y => y === x).length));
    const escalera = n.length >= 3 && n.every((x, i) => i === 0 || x === n[i - 1] + 1);
    const bono = iguales >= 3 ? 6 : escalera ? 4 : iguales === 2 ? 2 : 0;
    return (suma + bono) * (dados.some(d => d.c === 'estrella') ? 2 : 1);
  };
  const robar = (p, r) => {
    while (p.mano.length < MANO) {
      if (!p.saco.length) { if (!p.usados.length) break; p.saco = barajar(p.usados, r); p.usados = []; }
      const t = p.saco.pop(); p.mano.push({ t, c: tirar(t, r) });
    }
  };
  const nuevaRonda = (e, r) => {
    for (const p of e.j) {
      if (o.reparto) { p.usados.push(...p.mano.map(d => d.t)); p.mano = []; robar(p, r); }      // el saco sigue de una ronda a otra; al vaciarse vuelven los usados
      else { p.saco = barajar([...SACO], r); p.usados = []; p.mano = []; robar(p, r); }
    }
    e.lin = [0, 1, 2].map(() => [[], []]); e.toca = (e.ronda - 1) % 2; e.yaDesc = false;
  };
  const contarLinea = (e, k, golpes) => {        // primero las sumas, luego el golpe: quien suma menos baja 1 (2 con calavera; el escudo lo para)
    const [a, b] = e.lin[k], ta = totalLinea(a) + (o.reparto && a.length ? 0.5 : 0), tb = totalLinea(b) + (o.reparto && b.length ? 0.5 : 0);      // con reparto, tener dados gana a no tener ninguno
    if (ta === tb) return -1;
    const gana = ta > tb ? a : b, pierde = ta > tb ? b : a, quien = ta > tb ? 1 : 0;
    if (!pierde.some(d => d.c === 'escudo')) golpes[quien] += 1 + (gana.some(d => d.c === 'calavera') ? 1 : 0);
    return 1 - quien;
  };
  const puede = (e, q) => e.j[q].mano.length > 0 && e.lin.some(l => l[q].length < o.L);
  return {
    nombre: o.nombre, totalLinea,
    nuevo(r) { const e = { j: [0, 1].map(() => ({ vida: VIDA, mano: [], saco: o.reparto ? barajar([...SACO], r) : [], usados: [], desc: 4 })), ronda: 1, cuentas: 0, puestos: [0, 0], reparto: {} }; nuevaRonda(e, r); return e; },
    quien: e => e.toca,
    movimientos(e) {
      const p = e.j[e.toca], m = [], visto = new Set();
      p.mano.forEach((d, i) => e.lin.forEach((l, k) => { const clave = `${d.t}:${d.c}:${k}`; if (l[e.toca].length < o.L && !visto.has(clave)) { visto.add(clave); m.push({ k: 'pon', i, l: k }); } }));
      if (p.desc > 0 && !e.yaDesc && malos(p.mano).length) m.push({ k: 'desc', d: malos(p.mano) });
      return m;
    },
    aplicar(e, m, r) {
      const q = e.toca, p = e.j[q];
      if (m.k === 'desc') { for (const i of m.d) p.mano[i].c = tirar(p.mano[i].t, r); p.desc--; e.yaDesc = true; return; }
      const d = p.mano.splice(m.i, 1)[0], mia = e.lin[m.l][q];
      if (d.c === 'trebol') for (const x of mia) if (x.c === 1 || x.c === 2) x.c = tirar(x.t, r);      // el trébol relanza mis 1 y 2 de esa línea
      mia.push(d); e.puestos[q]++; e.yaDesc = false;
      if (o.continuo) {
        const l = e.lin[m.l];
        if (l[0].length === o.L && l[1].length === o.L) {              // la línea se llenó: se cuenta ahí mismo y se vacía
          const golpes = [0, 0]; contarLinea(e, m.l, golpes);
          e.j[0].vida -= golpes[0]; e.j[1].vida -= golpes[1]; e.cuentas++; e.ronda = e.cuentas + 1;
          for (const lado of [0, 1]) { e.j[lado].usados.push(...l[lado].map(x => x.t)); l[lado] = []; }
        }
        robar(p, r);
        e.toca = puede(e, 1 - q) ? 1 - q : q;
        return;
      }
      if (!o.reparto && p.saco.length) { const t = p.saco.pop(); p.mano.push({ t, c: tirar(t, r) }); }
      const llena = o.reparto ? e.j.every(x => !x.mano.length) : e.lin.every(l => l[0].length === o.L && l[1].length === o.L);
      if (llena) {
        if (o.reparto) for (const lado of [0, 1]) { const forma = e.lin.map(l => l[lado].length).sort((x, y) => y - x).join('-'); e.reparto[forma] = (e.reparto[forma] || 0) + 1; for (const l of e.lin) e.j[lado].usados.push(...l[lado].map(x => x.t)); }
        const ganadas = [0, 0], vivos = () => e.j.every(x => x.vida > 0);
        for (let k = 0; k < 3 && vivos(); k++) { const golpes = [0, 0], g = contarLinea(e, k, golpes); if (g >= 0) ganadas[g]++; e.j[0].vida -= golpes[0]; e.j[1].vida -= golpes[1]; }
        if (o.bonoRonda && vivos() && ganadas[0] !== ganadas[1]) e.j[ganadas[0] > ganadas[1] ? 1 : 0].vida -= o.bonoRonda;
        e.ronda++; e.cuentas += 3;
        if (e.j.every(x => x.vida > 0) && e.ronda <= 9) nuevaRonda(e, r);
      } else if (o.reparto ? e.j[1 - q].mano.length : e.lin.some(l => l[1 - q].length < o.L)) e.toca = 1 - q;
    },
    fin(e) {
      const [a, b] = e.j, tarde = o.continuo ? e.cuentas > 40 : e.ronda > 9;
      if (a.vida <= 0 || b.vida <= 0 || tarde) return { ganador: a.vida > b.vida ? 0 : b.vida > a.vida ? 1 : -1, como: a.vida <= 0 || b.vida <= 0 ? 'vida' : 'tiempo' };
      return null;
    },
    ocultar(e, yo, r) { if (o.oculto) for (const d of e.j[1 - yo].mano) d.c = tirar(d.t, r); },
    marca: e => (o.continuo ? e.cuentas : e.ronda), horizonte: o.continuo ? 2 : 1,       // el pensador imagina hasta la próxima cuenta (o dos)
    valorar(e, yo) { return 0.5 + (e.j[yo].vida - e.j[1 - yo].vida) / 12; },
    // El robot sencillo: pone cada dado donde más mejora su posición ahora mismo (cuenta 3,5 por cada hueco que falta llenar).
    simple(e, movs, r) {
      const yo = e.toca, desc = movs.find(m => m.k === 'desc');
      if (desc && desc.d.length >= 2) return desc;
      const valor = o.reparto
        ? (mia, suya) => (!mia.length && !suya.length ? 0 : Math.tanh((totalLinea(mia) + (mia.length ? 0.5 : 0) - totalLinea(suya) - (suya.length ? 0.5 : 0)) / 4))
        : (mia, suya) => Math.tanh((totalLinea(mia) - totalLinea(suya) + 3.5 * ((o.L - mia.length) - (o.L - suya.length))) / 5);
      let mejor = null, mejorV = -99;
      for (const m of movs) {
        if (m.k !== 'pon') continue;
        const d = e.j[yo].mano[m.i];
        let v = r() * 0.01;
        e.lin.forEach((l, k) => {
          const mia = k === m.l ? [...l[yo], d] : l[yo], suya = l[1 - yo];
          let x = valor(mia, suya);
          if (k === m.l && d.c === 'calavera') x += x > 0 ? 0.25 : -0.3;       // la calavera, donde voy ganando
          if (k === m.l && d.c === 'escudo') x += x < 0 ? 0.45 : -0.25;       // el escudo, donde voy perdiendo
          v += x;
        });
        if (v > mejorV) { mejorV = v; mejor = m; }
      }
      return mejor || movs[0];
    },
  };
}

// ------------------------------------------------------------------ 3. FAROL: póker de dados apostando vida
// Cada ronda los dos reciben 5 dados que solo ve su dueño. Pueden cambiar los que no les sirven (gasta un descarte).
// Luego apuestan: la ronda vale 1 de vida, y cualquiera puede subirla a 2; el otro acepta o se retira (pierde 1).
// Al mostrar, gana la mejor jugada de póker; si empatan en jugada, la suma más alta.
function farol(o = {}) {
  o = { nombre: 'Farol', ...o };
  const valor = mano => {                        // la mejor jugada, usando la estrella como comodín
    const n = mano.map(d => d.c).filter(num), comodines = mano.filter(d => d.c === 'estrella').length;
    let mejor = 0;
    const probar = nums => {
      const veces = {}; for (const x of nums) veces[x] = (veces[x] || 0) + 1;
      const g = Object.values(veces).sort((a, b) => b - a), d = Object.keys(veces).map(Number).sort((a, b) => a - b);
      const escalera = nums.length === 5 && d.length === 5 && d[4] - d[0] === 4;
      const rango = g[0] >= 5 ? 7 : g[0] === 4 ? 6 : g[0] === 3 && g[1] >= 2 ? 5 : escalera ? 4 : g[0] === 3 ? 3 : g[0] === 2 && g[1] === 2 ? 2 : g[0] === 2 ? 1 : 0;
      mejor = Math.max(mejor, rango * 100 + nums.reduce((s, x) => s + x, 0));
    };
    if (!comodines) probar(n); else for (let a = 1; a <= 6; a++) if (comodines === 1) probar([...n, a]); else for (let b = 1; b <= 6; b++) probar([...n, a, b]);
    return mejor;
  };
  const rango = mano => Math.floor(valor(mano) / 100);
  const TABLA = [], TABLA_FUERTE = [];           // cuánto valen 4.000 manos cualquiera (ya cambiadas), y las que subirían
  const sobran = mano => {                       // los dados que no forman parte de la jugada: los que conviene cambiar
    const n = {}; for (const d of mano) if (num(d.c)) n[d.c] = (n[d.c] || 0) + 1;
    return mano.map((d, i) => (d.c === 'estrella' || d.c === 'calavera' || d.c === 'escudo' || (num(d.c) && n[d.c] > 1) ? -1 : i)).filter(i => i >= 0);
  };
  const nuevaRonda = (e, r) => { e.manos = [0, 1].map(() => barajar([...SACO], r).slice(0, 5).map(t => ({ t, c: tirar(t, r) }))); e.abre = (e.ronda - 1) % 2; e.fase = 'cambio'; e.paso = 0; e.apuesta = 1; };
  const cerrar = (e, r) => { e.ronda++; if (e.j.every(p => p.vida > 0) && e.ronda <= 14) nuevaRonda(e, r); };
  const mostrar = (e, r) => {
    const v = e.manos.map(valor);
    if (v[0] !== v[1]) {
      const gana = v[0] > v[1] ? 0 : 1, pierde = 1 - gana;
      const cuanto = Math.max(0, e.apuesta + (e.manos[gana].some(d => d.c === 'calavera') ? 1 : 0) - (e.manos[pierde].some(d => d.c === 'escudo') ? 1 : 0));
      e.j[pierde].vida -= cuanto;
    }
    e.mostradas++; cerrar(e, r);
  };
  { const r = azarDe(7); for (let i = 0; i < 4000; i++) { const m = barajar([...SACO], r).slice(0, 5).map(t => ({ t, c: tirar(t, r) })); if (rango(m) < 3) for (const k of sobran(m)) m[k].c = tirar(m[k].t, r); const v = valor(m); TABLA.push(v); if (v >= 300) TABLA_FUERTE.push(v); } }
  return {
    nombre: o.nombre, valor, rango,
    nuevo(r) { const e = { j: [0, 1].map(() => ({ vida: VIDA, desc: 4 })), ronda: 1, mostradas: 0, retiradas: 0 }; nuevaRonda(e, r); return e; },
    quien: e => (e.fase === 'cambio' ? (e.paso === 0 ? e.abre : 1 - e.abre) : e.fase === 'responde' ? 1 - e.abre : e.abre),
    movimientos(e) {
      const q = this.quien(e);
      if (e.fase === 'cambio') { const s = sobran(e.manos[q]); return e.j[q].desc > 0 && s.length ? [{ k: 'queda' }, { k: 'cambia', d: s }] : [{ k: 'queda' }]; }
      if (e.fase === 'abre') return [{ k: 'normal' }, { k: 'sube' }];
      if (e.fase === 'responde') return e.apuesta === 1 ? [{ k: 'acepta' }, { k: 'sube' }] : [{ k: 'acepta' }, { k: 'retira' }];
      return [{ k: 'acepta' }, { k: 'retira' }];
    },
    aplicar(e, m, r) {
      const q = this.quien(e);
      if (e.fase === 'cambio') {
        if (m.k === 'cambia') { for (const i of m.d) e.manos[q][i].c = tirar(e.manos[q][i].t, r); e.j[q].desc--; }
        if (++e.paso === 2) e.fase = 'abre';
        return;
      }
      if (m.k === 'retira') { e.j[q].vida -= 1; e.retiradas++; return cerrar(e, r); }
      if (e.fase === 'abre') { if (m.k === 'sube') e.apuesta = 2; e.fase = 'responde'; return; }
      if (e.fase === 'responde' && m.k === 'sube') { e.apuesta = 2; e.fase = 'cierra'; return; }
      mostrar(e, r);
    },
    fin(e) {
      const [a, b] = e.j;
      if (a.vida <= 0 || b.vida <= 0 || e.ronda > 14) return { ganador: a.vida > b.vida ? 0 : b.vida > a.vida ? 1 : -1, como: a.vida <= 0 || b.vida <= 0 ? 'vida' : 'tiempo' };
      return null;
    },
    ocultar(e, yo, r) { for (const d of e.manos[1 - yo]) d.c = tirar(d.t, r); },
    marca: e => e.ronda, horizonte: 1,
    valorar(e, yo) { return 0.5 + (e.j[yo].vida - e.j[1 - yo].vida) / 12; },
    // El robot que calcula: sabe cada cuánto gana su jugada contra una mano cualquiera, sube cuando va fuerte, a veces
    // sube de farol cuando va muy flojo, y solo acepta una subida si su jugada aguanta contra manos fuertes.
    listo(e, movs, r) {
      const q = this.quien(e), v = valor(e.manos[q]);
      if (e.fase === 'cambio') return rango(e.manos[q]) < 3 && movs.length > 1 ? movs[1] : movs[0];
      const p = TABLA.filter(x => x < v).length / TABLA.length, fuerte = TABLA_FUERTE.filter(x => x < v).length / TABLA_FUERTE.length;
      if (e.fase === 'abre') return p > 0.66 || (p < 0.22 && r() < 0.5) ? movs[1] : movs[0];
      if (e.fase === 'responde' && e.apuesta === 1) return p > 0.7 || (p < 0.15 && r() < 0.35) ? movs[1] : movs[0];
      return fuerte > 0.34 ? movs[0] : movs[1];                     // ante una subida: acepta si gana al menos 1 de cada 3 veces a una mano fuerte
    },
    // El robot sencillo: cambia lo que no le sirve si su jugada es floja, sube con trío o más y se retira ante una subida si no tiene al menos un par.
    simple(e, movs) {
      const q = this.quien(e), rg = rango(e.manos[q]);
      if (e.fase === 'cambio') return rg < 3 && movs.length > 1 ? movs[1] : movs[0];
      if (e.fase === 'abre') return rg >= 3 ? movs[1] : movs[0];
      if (e.fase === 'responde') return e.apuesta === 1 ? (rg >= 3 ? movs[1] : movs[0]) : (rg >= 1 ? movs[0] : movs[1]);
      return rg >= 1 ? movs[0] : movs[1];
    },
  };
}

// ------------------------------------------------------------------ los robots y el torneo
const robots = {
  azar: (juego, e, movs, r) => movs[Math.floor(r() * movs.length)],
  sencillo: (juego, e, movs, r) => juego.simple(e, movs, r),
  imo: (juego, e, movs, r) => juego.imo(e, movs, r),
  pensador: veces => (juego, e, movs, r) => {
    if (juego.listo) return juego.listo(e, movs, r);
    const yo = juego.quien(e), tope = juego.horizonte ? juego.marca(e) + juego.horizonte : Infinity;
    let mejor = movs[0], mejorV = -1;
    for (const m of movs) {
      let v = 0;
      for (let i = 0; i < veces; i++) {
        const c = copia(e);
        juego.ocultar(c, yo, r);                                       // no ve lo oculto del rival: se lo imagina
        juego.aplicar(c, m, r);
        for (let pasos = 0; !juego.fin(c) && juego.marca(c) < tope && pasos < 3000; pasos++) { const ms = juego.movimientos(c); juego.aplicar(c, ms.length === 1 ? ms[0] : juego.simple(c, ms, r), r); }
        const f = juego.fin(c);
        v += f ? (f.ganador === yo ? 1 : f.ganador === -1 ? 0.5 : 0) : Math.max(0, Math.min(1, juego.valorar(c, yo)));
      }
      if (v > mejorV) { mejorV = v; mejor = m; }
    }
    return mejor;
  },
};
function partida(juego, bots, r) {
  const e = juego.nuevo(r), decisiones = [0, 0];
  for (let pasos = 0; !juego.fin(e) && pasos < 3000; pasos++) {
    const q = juego.quien(e), movs = juego.movimientos(e);
    if (movs.length > 1) decisiones[q]++;
    juego.aplicar(e, movs.length === 1 ? movs[0] : bots[q](juego, e, movs, r), r);
  }
  return { ...(juego.fin(e) || { ganador: -1, como: 'tiempo' }), decisiones, e };
}
// Juega «n» partidas entre dos robots, alternando quién empieza. Devuelve cuánto gana el primero (los empates valen medio).
function torneo(juego, a, b, n, semilla) {
  const r = azarDe(semilla), s = { gana: 0, empata: 0, pierde: 0, decisiones: 0, como: {}, rondas: 0, choques: 0, puestos: 0, formas: {} };
  for (let i = 0; i < n; i++) {
    const cambiado = i % 2 === 1, res = partida(juego, cambiado ? [b, a] : [a, b], r), g = res.ganador === -1 ? -1 : cambiado ? 1 - res.ganador : res.ganador;
    s[g === 0 ? 'gana' : g === 1 ? 'pierde' : 'empata']++;
    s.decisiones += res.decisiones[cambiado ? 1 : 0]; s.como[res.como] = (s.como[res.como] || 0) + 1;
    s.rondas += res.e.ronda ? res.e.ronda - 1 : res.e.turno - 1; s.choques += res.e.choques || res.e.mostradas || 0; s.puestos += res.e.puestos ? res.e.puestos[cambiado ? 1 : 0] : 0;
    if (res.e.reparto) for (const [k, v] of Object.entries(res.e.reparto)) s.formas[k] = (s.formas[k] || 0) + v;
    if (res.e.cuenta) for (const [k, quien] of [['A', cambiado ? 1 : 0], ['B', cambiado ? 0 : 1]]) for (const [x, v] of Object.entries(res.e.cuenta[quien])) s[k + x] = (s[k + x] || 0) + v;
  }
  const estilo = k => (s[k + 'ataques'] ? { dadosPorAtaque: +(s[k + 'dadosAtaque'] / s[k + 'ataques']).toFixed(2), dadosPorRespuesta: +(s[k + 'dadosRespuesta'] / Math.max(1, s[k + 'respuestas'])).toFixed(2), sacasPorPartida: +(s[k + 'sacas'] / n).toFixed(1), aguantaDeCada100: Math.round(100 * s[k + 'aguanta'] / Math.max(1, s[k + 'respuestas'])) } : null);
  return { pct: Math.round(100 * (s.gana + s.empata / 2) / n), empates: Math.round(100 * s.empata / n), decisiones: +(s.decisiones / n).toFixed(1), rondas: +(s.rondas / n).toFixed(1), puestos: +(s.puestos / n).toFixed(1), como: s.como, formas: s.formas, estiloA: estilo('A'), estiloB: estilo('B') };
}

const [nPartidas = '400', veces = '10', cuales = ''] = process.argv.slice(2);
const REGLAS = {
  hoy: duelo({ nombre: 'Las reglas de hoy', max: 5 }),
  duelo: duelo({ nombre: 'Duelo con iniciativa (descartada)', oculto: true, aguantar: true, margen: 5, iniciativa: true, reciclar: true, sacar: false, extra: false }),
  choque: choque({ nombre: 'C · Choque a la vez, la propuesta (hasta 3 dados, robas 2, golpe fuerte por 5 o más)' }),
  choqueSin: choque({ nombre: 'Variante de C · Choque a la vez (sin golpe fuerte)', margen: 0 }),
  choque5: choque({ nombre: 'Variante de C · Choque a la vez (hasta 5 dados)', max: 5 }),
  choqueRoba1: choque({ nombre: 'Variante de C · Choque a la vez (robas solo 1)', roba: 1 }),
  lineas: lineas({ nombre: 'Variante de A · Tres líneas (3 dados por línea, por rondas)' }),
  lineas2: lineas({ nombre: 'Variante de A · Tres líneas (2 dados por línea, por rondas)', L: 2 }),
  lineasBono: lineas({ nombre: 'Variante de A · Tres líneas (3 dados, por rondas, quien gana más líneas golpea 1 más)', bonoRonda: 1 }),
  lineasSeguido: lineas({ nombre: 'Variante de A · Tres líneas (3 dados, cada línea se cuenta al llenarse)', continuo: true }),
  lineasSeguido2: lineas({ nombre: 'Variante de A · Tres líneas (2 dados, cada línea se cuenta al llenarse)', L: 2, continuo: true }),
  lineas2Bono: lineas({ nombre: 'Variante de A · Tres líneas (2 dados por línea, por rondas, quien gana más líneas golpea 1 más)', L: 2, bonoRonda: 1 }),
  reparto: lineas({ nombre: 'Variante de A · Tres líneas (repartes tu mano de 5; sin golpe de más por ganar la ronda)', reparto: 5 }),
  repartoBono: lineas({ nombre: 'A · Tres líneas, la propuesta (repartes tu mano de 5, tope de 3 por línea; quien gana más líneas golpea 1 más)', reparto: 5, bonoRonda: 1 }),
  farol: farol({ nombre: 'B · Farol' }),
};
const pensador = robots.pensador(+veces), n = +nPartidas, lento = Math.max(40, Math.round(n / 4));
console.log(`Partidas por prueba: ${n} (${lento} donde juega el pensador, que tarda más). El pensador imagina ${veces} veces cada jugada.\n`);
for (const [id, juego] of Object.entries(REGLAS)) {
  if (cuales && !cuales.split(',').includes(id)) continue;
  const t0 = Date.now();
  const base = torneo(juego, robots.sencillo, robots.sencillo, n, 11), sa = torneo(juego, robots.sencillo, robots.azar, n, 22), ps = torneo(juego, pensador, robots.sencillo, lento, 33), pa = torneo(juego, pensador, robots.azar, lento, 44);
  console.log(`== ${juego.nombre} ==`);
  console.log(`  sencillo contra azar:      gana ${sa.pct} de cada 100`);
  console.log(`  pensador contra azar:      gana ${pa.pct} de cada 100`);
  console.log(`  pensador contra sencillo:  gana ${ps.pct} de cada 100   ← cuánto premia pensar más`);
  console.log(`  entre dos sencillos: ${base.empates} de cada 100 acaban en empate · ${base.decisiones} decisiones por jugador · ${base.rondas} ${id.startsWith('lineasSeguido') ? 'cuentas' : id.startsWith('lineas') || id.startsWith('reparto') || id === 'farol' ? 'rondas' : 'turnos'}${base.puestos ? ` · ${base.puestos} dados puestos por jugador` : ''} · terminan por ${JSON.stringify(base.como)}`);
  if (juego.imo) {
    const si = torneo(juego, robots.sencillo, robots.imo, n, 55), pi = torneo(juego, pensador, robots.imo, lento, 66), ai = torneo(juego, robots.azar, robots.imo, n, 77);
    console.log(`  contra Imo (nivel 1): quien juega al azar le gana ${ai.pct} de cada 100 · con sentido común, ${si.pct} · pensando, ${pi.pct} · dura ${si.rondas} choques`);
  }
  if (Object.keys(ps.formas).length) console.log(`  cómo se reparten los dados (pensador contra sencillo): ${JSON.stringify(ps.formas)}`);
  if (ps.estiloA) console.log(`  cómo juega el pensador: ${JSON.stringify(ps.estiloA)}\n  cómo juega el sencillo: ${JSON.stringify(ps.estiloB)}`);
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
}
