// Supabase falso para recorrer Gestión en el navegador sin red (lo usa recorrido-gestion.js).
// window.__MENU trae la carta; las tablas viven en window.__G y las llamadas quedan en window.__G.calls.
(function () {
  var M = window.__MENU || { categories: [], dishes: [] };
  var G = window.__G = {
    calls: [],
    tables: {
      categories: M.categories, dishes: M.dishes, cost_areas: [], expenses: [], suppliers: [],
      employees: [{ id: 11, name: "Ana Pérez", job_title: "Mesonera", area_id: null, pay_quincena: 150, monthly_extra: 40, active: true },
                  { id: 12, name: "Luis Gómez", job_title: "Cocinero", area_id: null, pay_quincena: 180, monthly_extra: 40, active: true },
                  { id: 13, name: "Rosa Díaz", job_title: "Cajera", area_id: null, pay_quincena: 160, monthly_extra: 0, active: false },
                  { id: 14, name: "Marta Socia", job_title: "Socia", area_id: null, pay_quincena: 0, monthly_extra: 0, active: true }],
      payroll_adjustments: [], payroll_payments: [], kitchen_stations: [], employee_pay: [],
      // Cuentas del personal: lo que pasó «A la quincena» (Luis, y Rosa que ya no trabaja: así quedaba antes, sin quincena)
      pos_tab_moves: [{ id: 81, employee_id: 12, kind: "consumo", amount_ref: 7, note: "Almuerzo", created_by: "caja", created_at: new Date(Date.now() - 3600e3).toISOString() },
                      { id: 82, employee_id: 12, kind: "descuento_nomina", amount_ref: -7, note: "A la quincena (pasa del tope de Ref 40 del bono)", created_by: "dueno", created_at: new Date().toISOString() },
                      { id: 83, employee_id: 13, kind: "consumo", amount_ref: 12, note: "Almuerzo", created_by: "caja", created_at: new Date(Date.now() - 3600e3).toISOString() },
                      { id: 84, employee_id: 13, kind: "descuento_nomina", amount_ref: -12, note: "Pasa a la quincena (ya no trabaja)", created_by: "dueno", created_at: new Date().toISOString() }],
      gestion_settings: [{ id: 1, iva_pct: 16, report_emails: "", alert_emails: "", alert_cash_diff: 5, meta_pct: 0, meta_insumos_pct: 35, meta_nomina_pct: 25, meta_comisiones_pct: 2, meta_cocina_min: 15, meta_calificacion: 4.5, opinion_qr: true, opinion_google: "", opinion_alerta: true }],
      ingredients: [{ id: 1, name: "Harina de trigo", buy_unit: "kg", buy_qty: 1, buy_price: 1.5, waste_pct: 0, stock_qty: 0, min_qty: 0 },
                    { id: 2, name: "Cerdo molido", buy_unit: "kg", buy_qty: 1, buy_price: 6, waste_pct: 0, stock_qty: 0, min_qty: 0 },
                    { id: 3, name: "Azúcar", buy_unit: "kg", buy_qty: 1, buy_price: 2, waste_pct: 0, stock_qty: 0, min_qty: 0 },
                    { id: 4, name: "Vinagre", buy_unit: "l", buy_qty: 1, buy_price: 3, waste_pct: 0, stock_qty: 0, min_qty: 0 },
                    // Preparación: su precio lo pone la base de datos (400 g de azúcar + 400 ml de vinagre = 2,00 por 1,5 L)
                    { id: 5, name: "Salsa de la casa", buy_unit: "l", buy_qty: 1.5, buy_price: 2, waste_pct: 0, stock_qty: 0, min_qty: 0, is_prep: true },
                    { id: 6, name: "Agua (botella)", buy_unit: "unidad", buy_qty: 1, buy_price: 0, waste_pct: 0, stock_qty: 0, min_qty: 6, zone: "afuera" }],
      prep_items: [{ id: 1, prep_id: 5, ingredient_id: 3, qty: 400, unit: "g", position: 1 }, { id: 2, prep_id: 5, ingredient_id: 4, qty: 400, unit: "ml", position: 2 }],
      recipe_items: [], price_updates: [], price_history: [], attendance_events: [], inventory_movements: [], customers: [], daily_sales: [], historic_product_sales: [],
      // Un pago de Binance que nadie comprobó (Dinero › Ventas › Pagos por comprobar)
      pos_payments: [{ id: 1, order_id: 9, method: "binance", amount: 20, reference: "BN-778", created_by: 11, created_at: new Date(Date.now() - 3 * 3600e3).toISOString() }],
      promos: [{ id: 1, name: "Happy hour", percent: 20, days: [1, 2, 3, 4], start_time: "15:00:00", end_time: "18:00:00", date_from: null, date_to: null, dish_ids: [], category_ids: [3], active: true }]
    }
  };
  // Datos propios de una prueba (window.__EXTRA) e internet lento por tabla (window.__DELAY = { dishes: 1500 })
  if (window.__EXTRA) window.__EXTRA(G);
  var gy = M.dishes.find(function (d) { return d.name === "Gyozas"; });
  if (gy) G.tables.recipe_items = [{ id: 1, dish_id: gy.id, variant: "", ingredient_id: 1, qty: 80, unit: "g", position: 1 }, { id: 2, dish_id: gy.id, variant: "", ingredient_id: 2, qty: 60, unit: "g", position: 2 },
                                   { id: 3, dish_id: gy.id, variant: "", ingredient_id: 5, qty: 30, unit: "ml", position: 3 }];
  // Otra entrada (para comparar dentro de la categoría) y el agua, cuyo precio de compra falta
  var imo = M.dishes.find(function (d) { return d.name === "Imo mochi"; }), agua = M.dishes.find(function (d) { return d.name === "Agua"; });
  if (imo) G.tables.recipe_items.push({ id: 4, dish_id: imo.id, variant: "", ingredient_id: 1, qty: 50, unit: "g", position: 1 });
  if (agua) G.tables.recipe_items.push({ id: 5, dish_id: agua.id, variant: "", ingredient_id: 6, qty: 1, unit: "unidad", position: 1 });
  // Ventas del sistema anterior (2 años): 500 gyozas enlazadas a la carta y un producto que ya no está
  if (gy) G.tables.historic_product_sales = [{ id: 1, source: "syth", period_from: "2024-11-09", period_to: "2026-11-06", code: "10", name: "GYOZAS", qty: 500, net: 2155, dish_id: gy.id, variant: "" },
                                             { id: 2, source: "syth", period_from: "2024-11-09", period_to: "2026-11-06", code: "99", name: "COMBO VIEJO", qty: 80, net: 400, dish_id: null, variant: "" }];
  // Como la base de datos: el costo de una preparación es la suma de sus ingredientes
  var UF = { kg: 1000, g: 1, l: 1000, ml: 1, unidad: 1 };
  function prepCost(id) {
    return G.tables.prep_items.filter(function (l) { return l.prep_id === id; }).reduce(function (t, l) {
      var i = G.tables.ingredients.find(function (x) { return x.id === l.ingredient_id; });
      return t + l.qty * UF[l.unit] / (i.buy_qty * UF[i.buy_unit]) * i.buy_price / (1 - (i.waste_pct || 0) / 100);
    }, 0);
  }
  function res(data) { return Promise.resolve({ data: data, error: null }); }
  // Quincenas como la base (nomina.sql, nom_fila): días trabajados, sueldo de esa quincena, ajustes, cuenta y lo que cobra
  function r2(n) { return Math.round(n * 100) / 100; }
  function q0(d) { d = String(d).slice(0, 10); return d.slice(0, 8) + (Number(d.slice(8, 10)) >= 16 ? "16" : "01"); }
  function q1(d) { d = q0(d); if (d.slice(8) === "01") return d.slice(0, 8) + "15"; return d.slice(0, 8) + String(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate()); }
  function difDias(a, b) { return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5); }
  function ccs(ts) { return new Date(new Date(ts).getTime() - 4 * 3600e3).toISOString().slice(0, 10); }
  function trabaja(e, d0, d1) { return (!e.start_date || e.start_date <= d1) && (!e.end_date || e.end_date >= d0) && (!!e.active || !!e.end_date); }
  function sueldo(e, d) {
    var h = G.tables.employee_pay.filter(function (p) { return p.employee_id === e.id; }).sort(function (a, b) { return a.since < b.since ? -1 : 1; });
    var x = h.filter(function (p) { return p.since <= d; }).pop() || h[0];
    return x ? { pay: Number(x.pay_quincena), extra: Number(x.monthly_extra) } : { pay: Number(e.pay_quincena) || 0, extra: Number(e.monthly_extra) || 0 };
  }
  function periodoDe(m) { return m.period ? String(m.period).slice(0, 10) : q0(ccs(m.created_at)); }
  function fila(e, d0) {
    var d1 = q1(d0), de = difDias(d0, d1) + 1, s = sueldo(e, d0), tr = trabaja(e, d0, d1), dias = 0, f = null, t = null, base = 0;
    if (tr) { f = e.start_date && e.start_date > d0 ? e.start_date : d0; t = e.end_date && e.end_date < d1 ? e.end_date : d1; dias = Math.max(difDias(f, t) + 1, 0); base = dias >= de ? s.pay : r2(s.pay * dias / de); }
    var adj = G.tables.payroll_adjustments.filter(function (a) { return a.employee_id === e.id && String(a.period).slice(0, 10) === d0; });
    var suma = function (ks) { return adj.filter(function (a) { return ks.indexOf(a.kind) >= 0; }).reduce(function (x, a) { return x + Number(a.amount_ref); }, 0); };
    var cta = G.tables.pos_tab_moves.filter(function (m) { return m.employee_id === e.id && m.kind === "descuento_nomina" && !m.voided_at && periodoDe(m) === d0; })
      .reduce(function (x, m) { return x - Number(m.amount_ref); }, 0);
    var mas = suma(["extra", "bono"]), menosT = suma(["falta", "tarde"]), bruto = base + mas, menos = Math.min(menosT, bruto), tras = bruto - menos, deudas = suma(["descuento"]) + cta;
    var cobra = Math.max(r2(tras - deudas), 0);
    return { employee_id: e.id, trabaja: tr, paga: tr && (s.pay > 0 || bruto > 0), sueldo: s.pay, extra_mes: s.extra, desde: f, hasta: t, dias: dias, de: de,
      entro: e.start_date && e.start_date > d0 && e.start_date <= d1 ? e.start_date : null, salio: e.end_date && e.end_date >= d0 && e.end_date <= d1 ? e.end_date : null,
      base: base, mas: r2(mas), menos: r2(menosT), deudas: r2(deudas), cuenta: r2(cta), cobra: cobra, no_alcanza: r2(deudas - (tras - cobra)),
      bono_ficha: tr && s.extra > 0 && !adj.some(function (a) { return a.kind === "bono" && a.source === "ficha"; }) ? r2(s.extra / 2 * dias / de) : 0,
      pagado: G.tables.payroll_payments.some(function (p) { return p.employee_id === e.id && String(p.period).slice(0, 10) === d0; }) };
  }
  function saldo(id) { return r2(G.tables.pos_tab_moves.filter(function (m) { return m.employee_id === id; }).reduce(function (x, m) { return x + Number(m.amount_ref); }, 0)); }
  // Tablas «vivas»: lo que se inserta o borra queda (para recorrer la nómina como en la base real)
  var LIVE = { payroll_adjustments: 1, payroll_payments: 1, kitchen_stations: 1, pos_tab_moves: 1 }, nextId = 100;
  function builder(t) {
    var rows = (G.tables[t] || []).slice(), b = {}, filt = [], del = false, borra = false;
    ["select", "order", "neq", "gte", "lte", "lt", "gt", "in", "limit", "is", "not", "or", "single", "maybeSingle"].forEach(function (m) { b[m] = function () { return b; }; });
    b.eq = function (k, v) { filt.push([k, v]); return b; };
    b.range = function (a, z) { rows = rows.slice(a, z + 1); return b; };
    ["insert", "update", "delete", "upsert"].forEach(function (m) { b[m] = function (v) {
      G.calls.push({ table: t, op: m, value: v });
      if (LIVE[t] && m === "insert") [].concat(v).forEach(function (r) { G.tables[t].push(Object.assign({ id: ++nextId, created_at: new Date().toISOString() }, r)); });
      if (LIVE[t] && m === "delete") del = true;
      if (m === "delete") borra = true;
      rows = []; return b; }; });
    b.then = function (ok, ko) {
      // window.__REFUSE = { tabla: "mensaje" }: la base no deja borrar (p. ej. un empleado con historial)
      if (borra && window.__REFUSE && window.__REFUSE[t]) { del = borra = false; return Promise.resolve({ data: null, error: { message: window.__REFUSE[t] } }).then(ok, ko); }
      if (del) { del = false; G.tables[t] = G.tables[t].filter(function (r) { return !filt.every(function (f) { return String(r[f[0]]) === String(f[1]); }); }); }
      var ms = window.__DELAY && window.__DELAY[t];
      if (ms) return new Promise(function (r) { setTimeout(r, ms); }).then(function () { return res(rows); }).then(ok, ko);
      return res(rows).then(ok, ko);
    };
    return b;
  }
  var R = {
    can_manage: function () { return true; },
    // «Llegó» en Pagos por comprobar: solo el dueño confirma a mano (29/11)
    pos_payment_verify_owner: function (a) { G.calls.push({ rpc: "pos_payment_verify_owner", args: a }); return true; },
    upsert_daily_sales: function (a) { G.calls.push({ rpc: "upsert_daily_sales", args: a }); return { date: a.p_date, items: (a.p_items || []).length, consumo: 0 }; },
    register_movement: function (a) { G.calls.push({ rpc: "register_movement", args: a }); return { stock: 0, unit: "kg", cost: 0 }; },
    // Como la base de datos: la receta de un plato (o tamaño) se reemplaza completa
    recipe_save: function (a) {
      G.calls.push({ rpc: "recipe_save", args: a });
      G.tables.recipe_items = G.tables.recipe_items.filter(function (l) { return !(l.dish_id === a.p_dish && (l.variant || "") === (a.p_variant || "")); })
        .concat(a.p_lines.map(function (l, k) { return { id: 300 + k + G.tables.recipe_items.length, dish_id: a.p_dish, variant: a.p_variant || "", ingredient_id: l.ingredient_id, qty: l.qty, unit: l.unit, position: k }; }));
      return a.p_lines.length;
    },
    svc_monthly: function () { return []; },
    svc_month: function (a) { return { month: a.p_month, info: { status: "borrador", rate: 100, max_from_bonus: 40 }, service_pos: 0, tips_pos: 0, service_hist: 0, lines: [],
      employees: G.tables.employees.map(function (e) { return { id: e.id, name: e.name, active: e.active, salio: e.end_date || null }; }) }; },
    perf_month: function () { return { no_data: true, people: [], rules: {} }; },
    announcements_admin: function () { return []; },
    gestion_opiniones: function (a) { G.calls.push({ rpc: "gestion_opiniones", args: a });
      return { dias: a.p_dias, puente_qr: false, impresos: 40, respondidas: 6, promedio: 4.2, estrellas: [1, 0, 1, 1, 3],
        por_mesonero: [{ nombre: "Nami", n: 4, promedio: 4.5, bajas: 0 }, { nombre: "Ana", n: 2, promedio: 3.5, bajas: 1 }],
        lista: [{ order_id: 9, visita: "17/11 20:10", respondida: "17/11 21:02", mesa: "Feria 4", mesonero: "Ana", rating: 1, comment: "La sopa llegó fría <b>y tardó</b>", name: "Luis", phone: "0414-123.45.67", cambios: 1 },
                { order_id: 8, visita: "17/11 19:40", respondida: "17/11 20:30", mesa: "Barra 2", mesonero: "Nami", rating: 5, comment: "¡Umai! El tonkotsu", name: "", phone: "", cambios: 0 },
                { order_id: 7, visita: "16/11 13:05", respondida: "16/11 15:00", mesa: "Para llevar", mesonero: "Nami", rating: 3, comment: "", name: "", phone: "", cambios: 0 }] };
    },
    gestion_clientes_repetidos: function () { G.calls.push({ rpc: "gestion_clientes_repetidos" });
      return G.unidos ? [] : [{ por: "cedula", clientes: [{ id: 21, name: "Ana Pérez", doc_id: "V12345678", phone: "04141234567", email: "", desde: "2026-11-24", origen: "pos", pedidos: 3 },
                                                         { id: 22, name: "Ana P.", doc_id: "12.345.678", phone: "", email: "", desde: "2026-11-24", origen: "pos", pedidos: 1 }] }]; },
    gestion_unir_clientes: function (a) { G.calls.push({ rpc: "gestion_unir_clientes", args: a }); G.unidos = true; return { id: a.p_queda, pedidos: 1 }; },
    // Clientes nuevos con el mismo teléfono creados el mismo día (solo para revisar; auditoría 30/11, E4)
    gestion_clientes_mismo_telefono: function () { G.calls.push({ rpc: "gestion_clientes_mismo_telefono" });
      return [{ dia: "2026-11-28", clientes: [{ id: 31, name: "Rin Díaz", doc_id: "V20111222", phone: "04145556107", hora: "19:42", atendio: "Mei" },
                                              { id: 32, name: "Zoe Díaz", doc_id: null, phone: "0414-555.61.07", hora: "19:58", atendio: "Mei" }] }]; },
    gestion_promo_guardar: function (a) { G.calls.push({ rpc: "gestion_promo_guardar", args: a }); return 2; },
    gestion_promo_borrar: function (a) { G.calls.push({ rpc: "gestion_promo_borrar", args: a }); },
    gestion_facturas: function (a) { G.calls.push({ rpc: "gestion_facturas", args: a }); var t = new Date().toISOString();
      return [{ id: 2, kind: "compra", path: "2026-11/fedcba9876543210fedcba9876543210.jpg", at: t, por: "Cajera", detalle: { insumos: [{ nombre: "Agua (botella)", cantidad: 12, unidad: "unidad" }] } },
              { id: 1, kind: "salida", path: "2026-11/0123456789abcdef0123456789abcdef.jpg", at: t, por: "Cajera", detalle: { motivo: "Compra de hielo", monto: 5, metodo: "efectivo_usd" } },
              // Una compra confirmada en Gestión › Inventario (o llegada por WhatsApp)
              { id: 3, kind: "compra", path: "2026-12/abcdef0123456789abcdef0123456789.jpg", at: t, por: "", detalle: { compra_id: 41, proveedor: "Distribuidora Oriente", numero: "004512", total_ref: 87.28 } }]; },
    gestion_ventas_hora: function (a) { G.calls.push({ rpc: "gestion_ventas_hora", args: a });
      var c = [], d = new Date(Date.now() - 56 * 864e5).toISOString().slice(0, 10);
      [5, 6, 7].forEach(function (dow) { for (var h = 12; h <= 21; h++) c.push({ dow: dow, hora: h, ventas: dow === 6 && h === 13 ? 85.2 : 10 + h + dow, pedidos: dow === 6 && h === 13 ? 6.5 : 2 }); });
      c.push({ dow: 2, hora: 19, ventas: 12, pedidos: 1 });
      return { desde: d, hasta: new Date().toISOString().slice(0, 10), semanas: a.p_weeks, primera: d, dias: { 2: 3, 5: 8, 6: 8, 7: 8 }, celdas: c }; },
    gestion_nomina: function (a) {
      G.calls.push({ rpc: "gestion_nomina", args: a });
      var d = q0(String(a.p_desde)), hoy = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10), man = new Date(Date.parse(hoy) + 864e5).toISOString().slice(0, 10), hasta = q1(d);
      var tiene = function (e) { return G.tables.payroll_adjustments.some(function (x) { return x.employee_id === e.id && String(x.period).slice(0, 10) === d; })
        || G.tables.payroll_payments.some(function (x) { return x.employee_id === e.id && String(x.period).slice(0, 10) === d; })
        || G.tables.pos_tab_moves.some(function (m) { return m.employee_id === e.id && m.kind === "descuento_nomina" && !m.voided_at && periodoDe(m) === d; }); };
      return { desde: d, hasta: hasta, dias: difDias(d, hasta) + 1, tasa: { fecha: hoy, eur: 1009.3413 }, proxima: { fecha: man, eur: 1010.5608 },
        ajustes: G.tables.payroll_adjustments.filter(function (x) { return String(x.period).slice(0, 10) === d; }).map(function (x) {
          return { id: x.id, employee_id: x.employee_id, kind: x.kind, days: x.days, amount: x.amount_ref, reason: x.reason, source: x.source || "manual", por: "dueno@ejemplo.test", at: x.created_at }; }),
        cuentas: G.tables.pos_tab_moves.filter(function (m) { return m.kind === "descuento_nomina" && !m.voided_at && periodoDe(m) === d; }).map(function (m) {
          return { id: m.id, employee_id: m.employee_id, amount: -Number(m.amount_ref), note: m.note, at: m.created_at }; }),
        pagos: G.tables.payroll_payments.filter(function (x) { return String(x.period).slice(0, 10) === d; }).map(function (x) {
          return { employee_id: x.employee_id, amount: x.amount_ref, rate: x.rate, bs: x.amount_bs, sueldo: x.salary_ref, base: x.base_ref, dias: x.days, detalle: x.detail, por: "dueno@ejemplo.test", at: x.created_at }; }),
        filas: G.tables.employees.filter(function (e) { return trabaja(e, d, hasta) || tiene(e); }).map(function (e) { return fila(e, d); }) };
    },
    // «Pagar»: vuelve a calcular y guarda solo si es lo que se vio; lo que no alcanzó vuelve a su cuenta
    gestion_nomina_pagar: function (a) {
      G.calls.push({ rpc: "gestion_nomina_pagar", args: a });
      var d = q0(String(a.p_desde)), e = G.tables.employees.find(function (x) { return x.id === a.p_emp; }), f = fila(e, d);
      if (f.pagado) throw new Error("La quincena de " + e.name + " ya está marcada como pagada");
      if (!f.trabaja) throw new Error(e.name + " no trabajó en esa quincena");
      if (Math.abs(f.cobra - a.p_visto) > 0.009) throw new Error("La quincena de " + e.name + " cambió mientras tanto: ahora son Ref " + f.cobra);
      G.tables.payroll_payments.push({ employee_id: e.id, period: d, amount_ref: f.cobra, rate: 1009.3413, amount_bs: r2(f.cobra * 1009.3413), salary_ref: f.sueldo, base_ref: f.base, days: f.dias,
        detail: f, created_at: new Date().toISOString() });
      if (f.no_alcanza > 0) G.tables.pos_tab_moves.push({ id: ++nextId, employee_id: e.id, kind: "no_alcanzo", amount_ref: f.no_alcanza, period: d, note: "No alcanzó", created_by: "dueno", created_at: new Date().toISOString() });
      return f;
    },
    svc_tabs: function () {
      return G.tables.employees.filter(function (e) { return e.active || saldo(e.id) !== 0; }).map(function (e) {
        return { id: e.id, name: e.name, alias: String(e.name).split(" ")[0], active: e.active, salio: e.end_date || null, limit: 100, balance: saldo(e.id),
          moves: G.tables.pos_tab_moves.filter(function (m) { return m.employee_id === e.id; }).slice().reverse().map(function (m) {
            return { id: m.id, at: m.created_at, kind: m.kind, amount: m.amount_ref, note: m.note, by: m.created_by || "", period: m.period || null, voided_at: m.voided_at || null,
              void_reason: m.void_reason || null, puede_anular: !m.voided_at && !m.month && ["anulacion", "no_alcanzo", "descuento_bono"].indexOf(m.kind) < 0 }; }) };
      });
    },
    svc_tab_move: function (a) {
      G.calls.push({ rpc: "svc_tab_move", args: a });
      var amt = a.p_kind === "abono" || a.p_kind === "descuento_nomina" ? -Math.abs(a.p_amount) : a.p_kind === "ajuste" ? a.p_amount : Math.abs(a.p_amount);
      G.tables.pos_tab_moves.push({ id: ++nextId, employee_id: a.p_emp, kind: a.p_kind, amount_ref: amt, period: a.p_period || null, note: a.p_note, created_by: "dueno", created_at: new Date().toISOString() });
      return saldo(a.p_emp);
    },
    svc_tab_anular: function (a) {
      G.calls.push({ rpc: "svc_tab_anular", args: a });
      var m = G.tables.pos_tab_moves.find(function (x) { return x.id === a.p_move; });
      m.voided_at = new Date().toISOString(); m.void_reason = a.p_reason;
      G.tables.pos_tab_moves.push({ id: ++nextId, employee_id: m.employee_id, kind: "anulacion", amount_ref: -m.amount_ref, voids_id: m.id, note: "Anula: " + a.p_reason, created_by: "dueno", created_at: m.voided_at });
      return saldo(m.employee_id);
    },
    gestion_contador: function (a) {
      G.calls.push({ rpc: "gestion_contador", args: a }); var m = String(a.p_mes), d = function (n) { return m.slice(0, 8) + n; };
      return { mes: m, hasta: d("30"), iva_pct: 16,
        dias: [{ fecha: d("06"), tasa: 990.5, fuente: "syth", tickets: 30, ventas: 325.39, servicio: 17.38, delivery: 0, metodos: {} },
               { fecha: d("14"), tasa: 1009.3413, fuente: "pos", tickets: 61, ventas: 1210.4, servicio: 111.81, delivery: 16.7,
                 metodos: { efectivo_usd: { ref: 420, monto: 420 }, pago_movil: { ref: 350.5, monto: 353774.13 }, punto_debito: { ref: 400.41, monto: 404156.29 }, zelle: { ref: 168, monto: 168 } } }],
        gastos: [{ fecha: m, concepto: "Alquiler", tipo: "Fijo del mes", clase: "fijo", monto: 900, factura: false },
                 { fecha: d("14"), concepto: "Compra de hielo & agua <2>", tipo: "Salida de caja (Efectivo $)", clase: "salida", monto: 5, factura: true }],
        servicio_personal: { pct: 23, fuente: "borrador", ref: null },
        nomina: [{ quincena: m, empleado: "Ana Pérez", ref: 120, tasa: 1009.3413, bs: 121120.96, fecha: d("15") }] };
    },
    // Indicadores de ejemplo (números inventados): 7 días contra los 7 anteriores, o 30 contra 30
    gestion_kpis: function (a) {
      G.calls.push({ rpc: "gestion_kpis", args: a });
      var n = a && a.p_dias === 30 ? 30 : 7, f = n / 7, dia = function (k) { return new Date(Date.now() - k * 864e5).toISOString().slice(0, 10); };
      var per = function (desde, hasta, x) {
        return { desde: desde, hasta: hasta, dias: n,
          ventas: { total: x.v * f, pedidos: Math.round(x.p * f), ticket: x.v / x.p,
                    canales: { mesa: { pedidos: Math.round(x.p * 0.7 * f), ventas: x.v * 0.68 * f }, llevar: { pedidos: Math.round(x.p * 0.22 * f), ventas: x.v * 0.21 * f },
                               delivery: { pedidos: Math.round(x.p * 0.08 * f), ventas: x.v * 0.11 * f } } },
          costos: { insumos_pct: x.ins, cobertura_pct: 88, insumos: x.v / 1.16 * x.ins / 100 * f, nomina: 470.8 * f, nomina_pct: x.nom, gastos: 352.6 * f, salidas: 30 * f,
                    comisiones: 41.2 * f, perdidas: 12.5 * f, servicio_local: 260.1 * f, netas: x.v / 1.16 * f, queda: x.v / 1.16 * x.q / 100 * f, queda_pct: x.q },
          servicio: { cocina_min: x.coc, cocina_n: Math.round(512 * f), mesa_min: x.mesa, mesa_n: Math.round(150 * f), calificacion: x.cal, calificaron: Math.round(23 * f), recibos_qr: Math.round(180 * f) },
          control: { descuentos: x.desc * f, descuentos_pct: x.desc / x.v * 100, anulados: Math.round(x.anu * f), anulados_monto: x.anu * 8.7 * f, cierres: n, cierres_fuera: x.cf, diferencia: x.dif } };
      };
      return { dias: n,
        actual: per(dia(n), dia(1), { v: 3520.4, p: 214, ins: 41.2, nom: 15.5, q: 39.8, coc: 14.2, mesa: 48, cal: 4.6, desc: 45.5, anu: 6, cf: 1, dif: -12.4 }),
        anterior: per(dia(2 * n), dia(n + 1), { v: 3210, p: 201, ins: 43, nom: 16.9, q: 36.1, coc: 15.8, mesa: 46, cal: 4.5, desc: 30.2, anu: 9, cf: 2, dif: -20.1 }) };
    },
    // Panel de ejemplo: ventas por día contra el año pasado, cobros por método y los 10 platos que más venden (números inventados)
    gestion_panel: function (a) {
      G.calls.push({ rpc: "gestion_panel", args: a });
      var n = a && a.p_dias === 30 ? 30 : 7, f = n / 7, dia = function (k) { return new Date(Date.now() - k * 864e5).toISOString().slice(0, 10); };
      var base = [305, 341, 372, 415, 1046, 1045, 496], serie = [];   // de martes a lunes, como el promedio real por día de la semana
      for (var k = n; k >= 1; k--) { var i = (n - k) % 7; serie.push({ dia: dia(k), ventas: k === 3 ? null : base[i], ventas_ant: k === 5 ? null : Math.round(base[i] * 1.1) }); }
      var pl = function (plato, cant, precio, costo) { var neto = precio / 1.16;
        return { plato: plato, cant: Math.round(cant * f), ventas: Math.round(cant * f) * precio, precio: precio, costo: costo, costo_pct: costo == null ? null : Math.round(costo / neto * 100),
                 deja: costo == null ? null : Math.round((neto - costo) * 100) / 100 }; };
      return { dias: n, desde: dia(n), hasta: dia(1), metas: { insumos_pct: 35, nomina_pct: 25, comisiones_pct: 2, cocina_min: 15, calificacion: 4.5 }, serie: serie,
        metodos: [{ metodo: "debito", ref: 2311.5 * f }, { metodo: "pago_movil", ref: 885.2 * f }, { metodo: "efectivo", ref: 228.4 * f }, { metodo: "otros", ref: 141.7 * f }],
        platos: [pl("Teuchi Peq", 90, 8, 4.72), pl("Luffy", 107, 6, 2.94), pl("Jugo Natural", 155, 3, 0.48), pl("Kisame Peq", 44, 10, 3.9), pl("Amaterasu Peq", 44, 10, 4.1),
                 pl("Hokage", 17, 25, 11.5), pl("Chilly D Ace Peq", 41, 10, 3.3), pl("Pollo Saiyan Peq", 44, 8, 2.32), pl("Tonkotsu Peq", 35, 10, 2.7), pl("Mochi", 40, 4, null)] };
    },
    gestion_meta: function () { return { dia: new Date().toISOString().slice(0, 10), meta: 620, vendido: 320.45, pedidos: 21, promedio: 617.94, dias: 8, pct: 0 }; },
    gestion_inicio: function () { return { hoy: new Date().toISOString().slice(0, 10), ventas: 352.5, pedidos: 21, ventas_semana_pasada: 300, pedidos_semana_pasada: 18, abiertas: 3, abiertas_monto: 41.8,
      caja: { abierta_desde: new Date(Date.now() - 5 * 3600e3).toISOString(), por: "Cajera" }, ultimo_cierre: { at: new Date(Date.now() - 20 * 3600e3).toISOString(), por: "Kai", notas: "", correo: "enviado" },
      laptop: new Date().toISOString(), impresion_atrasada: 0, poco_afuera: ["Agua (botella)"], precios_por_aprobar: 2, pagos_por_comprobar: 0,
      top_hoy: [{ name: "Gyozas", qty: 9 }, { name: "Ramen Naruto", qty: 7 }, { name: "Limonada rosa", qty: 5 }] }; },
    prep_save: function (a) {
      G.calls.push({ rpc: "prep_save", args: a });
      if (G.tables.ingredients.some(function (x) { return x.name.toLowerCase() === a.p_name.toLowerCase() && x.id !== a.p_id; })) throw new Error("Ya hay un insumo o una preparación que se llama «" + a.p_name + "»");
      var id = a.p_id || 50 + G.tables.ingredients.length, ing = G.tables.ingredients.find(function (x) { return x.id === id; });
      if (!ing) { ing = { id: id, waste_pct: 0, stock_qty: 0, min_qty: 0, is_prep: true }; G.tables.ingredients.push(ing); }
      Object.assign(ing, { name: a.p_name, buy_qty: a.p_qty, buy_unit: a.p_unit });
      G.tables.prep_items = G.tables.prep_items.filter(function (l) { return l.prep_id !== id; }).concat(a.p_lines.map(function (l, k) {
        return { id: 100 + k + G.tables.prep_items.length, prep_id: id, ingredient_id: l.ingredient_id, qty: l.qty, unit: l.unit, position: k + 1 }; }));
      ing.buy_price = Math.round(prepCost(id) * 100) / 100;
      return id;
    },
    menu_sales: function (a) { G.calls.push({ rpc: "menu_sales", args: a });
      return [[gy, 40], [imo, 10], [agua, 30]].filter(function (x) { return x[0]; }).map(function (x) { return { dish_id: x[0].id, variant: "", units: x[1], revenue: x[1] * x[0].price }; }); },
    import_data: function (a) {
      var rows = a.p_rows.map(function (r, i) {
        var bad = a.p_kind === "insumos" && !/^(kg|g|l|ml|unidad|kilos|litros)$/i.test(r.unidad || "");
        return { n: i + 1, st: bad ? "error" : "nuevo", msg: bad ? "Unidad no reconocida: «" + (r.unidad || "") + "»" : r.nombre };
      });
      G.calls.push({ rpc: "import_data", args: a });
      var c = function (s) { return rows.filter(function (x) { return x.st === s; }).length; };
      return { dry: a.p_dry, rows: rows, nuevo: c("nuevo"), actualiza: 0, error: c("error") };
    }
  };
  var session = { user: { id: "u1", email: "dueno@ejemplo.test" } };
  var client = {
    auth: {
      onAuthStateChange: function (cb) { setTimeout(function () { cb("SIGNED_IN", session); }, 0); return { data: { subscription: { unsubscribe: function () {} } } }; },
      getSession: function () { return res({ session: session }); },
      signOut: function (o) { window.__salir = (o && o.scope) || "global"; return res(null); }, signInWithPassword: function () { return res({ session: session }); },
      mfa: { getAuthenticatorAssuranceLevel: function () { return res({ currentLevel: "aal2" }); }, listFactors: function () { return res({ totp: [] }); } }
    },
    from: builder,
    storage: { from: function (b) { return { createSignedUrl: function (path, s) { G.calls.push({ storage: b, path: path, secs: s });
      return res({ signedUrl: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#eee"/><text x="20" y="200" font-size="22">Factura</text></svg>') }); } }; } },
    rpc: function (n, a) {
      return Promise.resolve().then(function () {
        // window.__RPC: respuestas propias de una prueba (o un error, lanzándolo)
        var f = (window.__RPC && window.__RPC[n]) || R[n];
        if (!f) return { data: null, error: { message: "función falsa no definida: " + n } };
        try { return { data: f(a || {}), error: null }; } catch (e) { return { data: null, error: e }; }
      });
    }
  };
  window.supabase = { createClient: function () { return client; } };
})();
