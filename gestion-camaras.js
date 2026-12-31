// Gestión › Ajustes › Cámaras: «Lo que ven las cámaras» (supabase/camaras.sql, función cam_indicadores). Archivo propio, como
// gestion-whatsapp.js. Los últimos 7 días: las mesas ocupadas por hora en cada salón, los platos que esperan en el pase por hora
// y los momentos en que la cámara vio más mesas ocupadas que cuentas abiertas en la caja. Los números los cuenta Nex en cada
// foto (lo que no se veía claro no se cuenta). Solo dueño/admin con 2FA: la función de la base lo comprueba.
// Usa la sesión de Gestión que publica la página en window.GESTION.
(function () {
  "use strict";
  var G = window.GESTION;
  var panel = document.querySelector('[data-panel="camaras"]');
  if (!G || !panel) return;
  var sb = G.sb, q = G.q, esc = G.esc, fail = G.fail;
  var nf0 = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 }), nf1 = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var DIA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  var S = { d: null, cargando: false };
  function $(id) { return document.getElementById(id); }
  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function dia(d) { var x = new Date(String(d).slice(0, 10) + "T12:00:00"); return DIA[x.getDay()] + " " + String(d).slice(8, 10) + "/" + String(d).slice(5, 7); }
  function hh(h) { return (h < 10 ? "0" : "") + h + ":00"; }
  function veces(k) { return k === 1 ? "1 vez" : nf0.format(k) + " veces"; }
  function mesas(k) { return nf0.format(k) + (k === 1 ? " mesa" : " mesas"); }
  function platos(k) { return nf0.format(k) + (k === 1 ? " plato" : " platos"); }
  function lista(xs) { return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " y " + xs[xs.length - 1]; }

  panel.innerHTML =
    '<div class="card" id="camInd">' +
      '<div class="row between"><h2 style="margin:0">Lo que ven las cámaras</h2><button type="button" id="camRefresh">Actualizar</button></div>' +
      '<p class="muted" id="camRango" style="margin:6px 0 0">Cargando…</p>' +
      '<div id="camBody"></div>' +
    "</div>" +
    '<dialog id="camFotoDlg"><div class="row between"><b id="camFotoTit"></b><button type="button" id="camFotoX">Cerrar</button></div>' +
      '<img id="camFotoImg" alt="Foto de la cámara en ese momento" style="display:block;width:100%;margin-top:10px;border-radius:10px"></dialog>';

  function load() {
    if (!G.ready() || S.cargando) return;
    S.cargando = true; $("camRefresh").disabled = true; $("camBody").style.opacity = S.d ? "0.5" : "";
    q(sb.rpc("cam_indicadores", {})).then(function (d) { S.d = d; draw(); }).catch(function (e) {
      var m = String((e && e.message) || e || "");
      $("camRango").textContent = /schema cache|does not exist|no definida/i.test(m) ? "Para ver esto, ejecuta supabase/camaras.sql en Supabase."
        : /failed to fetch|networkerror|load failed/i.test(m) ? "Sin conexión ahora: toca «Actualizar» para intentarlo otra vez." : "No se pudo cargar: " + m;
      if (!S.d) $("camBody").innerHTML = "";
    }).then(function () { S.cargando = false; $("camRefresh").disabled = false; $("camBody").style.opacity = ""; });
  }

  function draw() {
    var d = S.d || {}, cams = d.camaras || [], lect = n(d.lecturas);
    var salones = cams.filter(function (c) { return c.area === "salon"; }), cocinas = cams.filter(function (c) { return c.area === "cocina"; });
    $("camRango").textContent = "Del " + dia(d.desde) + " al " + dia(d.hasta) + " (los últimos " + n(d.dias) + " días, con hoy) · " +
      (lect === 1 ? "1 lectura" : nf0.format(lect) + " lecturas") + " de Nex.";
    if (!lect) {
      $("camBody").innerHTML = '<div class="empty">Todavía no hay lecturas. Cuando Nex mire el salón o la cocina, aquí verás las mesas ocupadas por hora, ' +
        "los platos en el pase y las mesas sin cuenta.</div>" + pie(cams);
      return;
    }
    $("camBody").innerHTML = fichas(d, salones, cocinas) +
      '<div class="pn-box"><h3>Mesas ocupadas por hora <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:600">· promedio de los días con lecturas</span></h3><div id="camSalon"></div></div>' +
      '<div class="pn-box"><h3>Platos esperando en el pase por hora</h3><div id="camPase"></div></div>' +
      '<div class="pn-box"><h3>Mesas ocupadas sin cuenta abierta</h3><div id="camSin"></div></div>' + pie(cams);
    mapaSalon($("camSalon"), salones);
    var conPase = cocinas.filter(function (c) { return n(c.lecturas); });
    $("camPase").innerHTML = conPase.length ? conPase.map(function (c, i) { return (conPase.length > 1 ? "<p style=\"margin:8px 0 4px\"><b>" + esc(c.nombre) + "</b></p>" : "") + '<div id="camPase' + i + '"></div>'; }).join("")
      : '<p class="muted">Sin lecturas del pase en estos días.</p>';
    conPase.forEach(function (c, i) { barrasPase($("camPase" + i), c); });
    sinCuenta($("camSin"), d, salones);
  }

  // Fichas como las de Inicio: lo más lleno, los clientes esperando, el pase y las mesas sin cuenta
  function ficha(label, value, detail, neg) {
    return '<div class="kpi"><span>' + label + "</span><b" + (neg ? ' class="neg"' : "") + ">" + value + "</b>" + (detail ? "<small>" + detail + "</small>" : "") + "</div>";
  }
  function fichas(d, salones, cocinas) {
    var lleno = null, espera = null, pase = null;
    salones.forEach(function (c) {
      var m = c.mas_lleno, tot = n(c.mesas_total);
      if (m && m.mesas_ocupadas != null) { var p = tot ? n(m.mesas_ocupadas) / tot : 0;
        if (!lleno || p > lleno.p || (p === lleno.p && n(m.mesas_ocupadas) > n(lleno.m.mesas_ocupadas))) lleno = { c: c, m: m, p: p }; }
      if (c.mas_esperando && (!espera || n(c.mas_esperando.clientes_esperando) > n(espera.m.clientes_esperando))) espera = { c: c, m: c.mas_esperando };
    });
    cocinas.forEach(function (c) { var m = c.mas_lleno; if (m && m.platos_en_pase != null && (!pase || n(m.platos_en_pase) > n(pase.m.platos_en_pase))) pase = { c: c, m: m }; });
    var hubo = salones.some(function (c) { return c.horas.some(function (h) { return h.mesas_ocupadas != null; }); });
    var cuando = function (x) { return esc(x.c.nombre) + ", " + dia(x.m.dia) + " a las " + esc(x.m.hora); };
    var comparan = salones.some(function (c) { return c.salon && c.horas.some(function (h) { return h.mesas_con_cuenta != null; }); }), sinTot = n(d.sin_cuenta_total);
    return '<div class="indg"><div class="kpis">' +
      ficha("Más lleno", lleno ? nf0.format(n(lleno.m.mesas_ocupadas)) + (n(lleno.c.mesas_total) ? " de " + nf0.format(n(lleno.c.mesas_total)) : "") : "—",
        lleno ? (n(lleno.m.mesas_ocupadas) === 1 ? "mesa ocupada · " : "mesas ocupadas · ") + cuando(lleno) : hubo ? "" : "sin mesas contadas") +
      ficha("Clientes esperando", espera ? nf0.format(n(espera.m.clientes_esperando)) : hubo ? "Nadie" : "—",
        espera ? "lo más que hubo esperando mesa · " + cuando(espera) : hubo ? "no se vio a nadie esperando mesa" : "") +
      ficha("Pase de cocina", pase ? platos(n(pase.m.platos_en_pase)) : "—", pase ? "lo más que esperó en el pase · " + cuando(pase) : "sin lecturas del pase") +
      ficha("Mesas sin cuenta", !comparan ? "—" : sinTot ? veces(sinTot) : "Ninguna",
        !comparan ? "no hay lecturas para comparar con la caja" : sinTot ? "la cámara vio más mesas ocupadas que cuentas abiertas" : "cada mesa ocupada tenía su cuenta", comparan && sinTot > 0) +
      "</div></div>";
  }

  // Horas con lecturas, en el orden del turno (de 6 a. m. a 6 a. m.) y sin huecos
  function horasDe(cams, campo) {
    var k = [];
    cams.forEach(function (c) { c.horas.forEach(function (h) { if (h[campo] != null) k.push((h.hora + 18) % 24); }); });
    if (!k.length) return [];
    var a = Math.min.apply(null, k), b = Math.max.apply(null, k), out = [];
    for (var i = a; i <= b; i++) out.push((i + 6) % 24);
    return out;
  }
  function porHora(c) { var by = {}; c.horas.forEach(function (h) { by[h.hora] = h; }); return by; }

  // Mesas ocupadas por hora: un cuadro por salón y hora, más oscuro = más lleno (el % de las mesas de ese salón)
  function mapaSalon(el, salones) {
    var horas = horasDe(salones, "mesas_ocupadas");
    var filas = salones.filter(function (c) { return c.horas.some(function (h) { return h.mesas_ocupadas != null; }); });
    if (!horas.length) { el.innerHTML = '<p class="muted">La cámara del salón todavía no contó mesas en estos días.</p>'; return; }
    var maxSin = 0;
    filas.forEach(function (c) { if (!n(c.mesas_total)) c.horas.forEach(function (h) { maxSin = Math.max(maxSin, n(h.mesas_ocupadas)); }); });
    function lvl(c, x) { var v = n(x.mesas_ocupadas), t = n(c.mesas_total) || maxSin; return v > 0 && t ? Math.max(1, Math.min(5, Math.ceil(v / t * 5))) : 0; }
    function tipOf(c, h) {
      var x = porHora(c)[h], t = n(c.mesas_total), r = "<b>" + esc(c.nombre) + " · " + hh(h) + " a " + hh((h + 1) % 24) + "</b><br>";
      if (!x || x.mesas_ocupadas == null) return r + "Sin lecturas a esta hora";
      r += nf1.format(n(x.mesas_ocupadas)) + (t ? " de " + mesas(t) : " mesas") + " ocupadas en promedio (hasta " + nf0.format(n(x.mesas_ocupadas_max)) + ")";
      var gente = [];
      if (x.personas != null) gente.push(nf1.format(n(x.personas)) + " clientes");
      if (x.clientes_esperando != null) gente.push(nf1.format(n(x.clientes_esperando)) + " esperando mesa (hasta " + nf0.format(n(x.clientes_esperando_max)) + ")");
      if (gente.length) r += "<br>" + gente.join(" · ");
      if (x.mesas_con_cuenta != null) r += "<br>En la caja: " + nf1.format(n(x.mesas_con_cuenta)) + " con cuenta abierta";
      return r + "<br>" + (n(x.lecturas) === 1 ? "1 lectura" : nf0.format(n(x.lecturas)) + " lecturas");
    }
    var g = '<div class="vh-grid" style="--cols:' + horas.length + ';grid-template-columns:56px repeat(var(--cols), minmax(18px, 1fr));min-width:calc(56px + var(--cols) * 20px)"><span></span>' +
      horas.map(function (h) { return '<span class="hd">' + h + "</span>"; }).join("");
    filas.forEach(function (c, i) {
      var by = porHora(c);
      g += '<span class="dy" title="' + esc(c.nombre) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c.nombre) + "</span>";
      horas.forEach(function (h) {
        var x = by[h], nd = !x || x.mesas_ocupadas == null;
        g += '<button type="button" class="c ' + (nd ? "nd" : "l" + lvl(c, x)) + '" data-k="' + i + "-" + h + '" aria-label="' + esc(tipOf(c, h).replace(/<br>/g, ". ").replace(/<[^>]+>/g, "")) + '"></button>';
      });
    });
    g += "</div>";
    var sinTotal = filas.filter(function (c) { return !n(c.mesas_total); }).map(function (c) { return esc(c.nombre); });
    el.innerHTML = '<div class="vh chart"><div class="vh-scroll">' + g + '</div><div class="tip" hidden></div></div>' +
      '<div class="vh vh-leg"><span style="display:inline-flex;align-items:center;gap:4px">Menos <i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><i class="l5"></i> Más</span>' +
      '<span>· el % de las mesas del salón ocupadas ·</span><span style="display:inline-flex;align-items:center;gap:4px"><i style="border:1.5px dashed var(--line)"></i> sin lecturas</span></div>' +
      (sinTotal.length ? '<p class="muted" style="margin:6px 0 0">' + lista(sinTotal) + ": sin mesas en la caja con ese nombre, el color va según lo más lleno que se vio.</p>" : "") +
      '<details class="tview"><summary>Ver tabla</summary><div class="scroll"><table class="tbl"><thead><tr><th>Salón</th>' +
      horas.map(function (h) { return '<th class="n">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      filas.map(function (c) { var by = porHora(c); return "<tr><td>" + esc(c.nombre) + (n(c.mesas_total) ? ' <span class="muted">(' + mesas(n(c.mesas_total)) + ")</span>" : "") + "</td>" +
        horas.map(function (h) { var x = by[h]; return '<td class="n">' + (x && x.mesas_ocupadas != null ? nf1.format(n(x.mesas_ocupadas)) : "—") + "</td>"; }).join("") + "</tr>"; }).join("") +
      '</tbody></table></div><p class="muted" style="margin:6px 0 0">Mesas ocupadas en promedio, por hora (de las 13 a las 14 va en «13»).</p></details>';
    var box = el.querySelector(".vh.chart"), tip = box.querySelector(".tip"), cur = null;
    function showTip(b) {
      if (cur) cur.classList.remove("on"); cur = b; b.classList.add("on");
      var k = b.dataset.k.split("-"); tip.innerHTML = tipOf(filas[Number(k[0])], Number(k[1])); tip.hidden = false;
      var br = box.getBoundingClientRect(), cr = b.getBoundingClientRect(), half = tip.offsetWidth / 2, cx = cr.left - br.left + cr.width / 2;
      var arriba = cr.top - br.top >= tip.offsetHeight + 10;
      tip.style.left = Math.min(Math.max(cx, half), br.width - half) + "px";
      tip.style.top = (arriba ? cr.top - br.top : cr.bottom - br.top) + "px";
      tip.style.transform = arriba ? "" : "translate(-50%, 8px)";
    }
    function hideTip() { tip.hidden = true; if (cur) cur.classList.remove("on"); cur = null; }
    box.addEventListener("pointermove", function (e) { var b = e.target.closest(".c"); if (b) showTip(b); else hideTip(); });
    box.addEventListener("pointerleave", hideTip);
    box.addEventListener("click", function (e) { var b = e.target.closest(".c"); if (b) showTip(b); });
    box.addEventListener("focusin", function (e) { var b = e.target.closest(".c"); if (b) showTip(b); });
    box.addEventListener("focusout", hideTip);
  }

  // Platos esperando en el pase: una barra por hora (el promedio), con la tabla debajo
  function topeLindo(v) {
    var step = Math.pow(10, Math.floor(Math.log10(v / 4))), m = [1, 2, 2.5, 5, 10].find(function (k) { return k * step * 4 >= v; });
    return Math.max(4, m * step * 4);
  }
  function barrasPase(el, c) {
    var horas = horasDe([c], "platos_en_pase"), by = porHora(c);
    var v = horas.map(function (h) { return by[h] && by[h].platos_en_pase != null ? n(by[h].platos_en_pase) : null; });
    var W = Math.max(280, el.clientWidth || 560), H = 190, L = 34, B = 22, T = 10, slot = (W - L) / horas.length;
    var max = topeLindo(Math.max.apply(null, v.map(function (x) { return x || 0; }).concat([1])));
    var bw = Math.max(3, Math.min(24, slot - Math.max(2, slot * 0.3))), every = Math.ceil(26 / slot);
    function y(x) { return T + (H - T - B) * (1 - x / max); }
    var g = "";
    for (var i = 0; i <= 4; i++) { var gv = max * i / 4, yy = y(gv);
      g += '<line class="grid" x1="' + L + '" x2="' + W + '" y1="' + yy + '" y2="' + yy + '"/><text class="axis" x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + nf1.format(gv).replace(/,0$/, "") + "</text>"; }
    horas.forEach(function (h, k) {
      var x = L + k * slot + (slot - bw) / 2;
      if (v[k] > 0) { var top = y(v[k]), r = Math.min(4, bw / 2, H - B - top);
        g += '<path class="real" d="M' + x + "," + (H - B) + "V" + (top + r) + "Q" + x + "," + top + " " + (x + r) + "," + top + "H" + (x + bw - r) +
          "Q" + (x + bw) + "," + top + " " + (x + bw) + "," + (top + r) + "V" + (H - B) + 'Z"/>'; }
      if (k % every === 0) g += '<text class="axis" x="' + (x + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + h + "</text>";
    });
    horas.forEach(function (h, k) { g += '<rect class="hit" tabindex="0" data-i="' + k + '" x="' + (L + k * slot) + '" y="' + T + '" width="' + slot + '" height="' + (H - T - B) + '"/>'; });
    function tipOf(k) {
      var x = by[horas[k]], r = "<b>" + hh(horas[k]) + " a " + hh((horas[k] + 1) % 24) + "</b><br>";
      if (!x || x.platos_en_pase == null) return r + "Sin lecturas a esta hora";
      return r + nf1.format(n(x.platos_en_pase)) + " platos esperando en promedio (hasta " + nf0.format(n(x.platos_en_pase_max)) + ")" +
        (x.personas_trabajando != null ? "<br>" + nf1.format(n(x.personas_trabajando)) + " personas trabajando" : "") + "<br>" + (n(x.lecturas) === 1 ? "1 lectura" : nf0.format(n(x.lecturas)) + " lecturas");
    }
    el.innerHTML = '<div class="chart"><svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '" role="img" aria-label="Platos esperando en el pase por hora; los números están en la tabla de abajo">' + g +
      '</svg><div class="tip" hidden></div></div><details class="tview"><summary>Ver tabla</summary><div class="scroll"><table class="tbl"><thead><tr><th>Hora</th>' +
      '<th class="n">Platos en el pase</th><th class="n">Lo más</th><th class="n">Lecturas</th></tr></thead><tbody>' + horas.map(function (h) {
        var x = by[h], ok = x && x.platos_en_pase != null;
        return "<tr><td>" + hh(h) + '</td><td class="n">' + (ok ? nf1.format(n(x.platos_en_pase)) : "—") + '</td><td class="n">' + (ok ? nf0.format(n(x.platos_en_pase_max)) : "—") +
          '</td><td class="n">' + (x ? nf0.format(n(x.lecturas)) : "0") + "</td></tr>";
      }).join("") + "</tbody></table></div></details>";
    var svg = el.querySelector("svg"), tip = el.querySelector(".tip"), cur = null;
    function hide() { tip.hidden = true; if (cur) cur.classList.remove("on"); cur = null; }
    function show(hit) {
      if (cur !== hit) { if (cur) cur.classList.remove("on"); cur = hit; hit.classList.add("on"); }
      var k = +hit.dataset.i, esc2 = svg.getBoundingClientRect().width / W;
      tip.innerHTML = tipOf(k); tip.hidden = false;
      var left = (L + (k + 0.5) * slot) * esc2, half = tip.offsetWidth / 2, wpx = svg.getBoundingClientRect().width;
      tip.style.left = Math.min(Math.max(left, half), wpx - half) + "px"; tip.style.top = y(v[k] || 0) * esc2 + "px";
    }
    svg.addEventListener("pointermove", function (e) { var hit = e.target.closest(".hit"); if (hit) show(hit); else hide(); });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("click", function (e) { var hit = e.target.closest(".hit"); if (hit) show(hit); });
    svg.addEventListener("focusin", function (e) { var hit = e.target.closest(".hit"); if (hit) show(hit); });
    svg.addEventListener("focusout", hide);
  }

  // Los momentos con más mesas ocupadas que cuentas abiertas en la caja, lo más reciente primero, con la foto si todavía está
  function sinCuenta(el, d, salones) {
    var xs = d.sin_cuenta || [], tot = n(d.sin_cuenta_total);
    var comparan = salones.filter(function (c) { return c.salon; });
    if (!comparan.length) { el.innerHTML = '<p class="muted">Ninguna cámara del salón se llama como sus mesas en la caja (Tokio, Edo…): sin eso no se pueden comparar.</p>'; return; }
    if (!xs.length) {
      el.innerHTML = '<p class="muted" style="margin:0">' + (salones.some(function (c) { return c.horas.some(function (h) { return h.mesas_con_cuenta != null; }); })
        ? "Ninguna: cada vez que la cámara contó las mesas, las ocupadas tenían su cuenta abierta." : "Todavía no hay mesas contadas para comparar con la caja.") + "</p>";
      return;
    }
    el.innerHTML = '<div class="scroll"><table class="tbl"><thead><tr><th>Cuándo</th><th>Salón</th><th class="n hide-sm">Ocupadas</th><th class="n hide-sm">Con cuenta</th><th class="n">Sin cuenta</th>' +
      '<th class="hide-sm">Lo que vio Nex</th><th></th></tr></thead><tbody>' + xs.map(function (x, i) {
        return '<tr><td><span style="white-space:nowrap">' + dia(x.dia) + "</span> <b>" + esc(x.hora) + "</b></td><td>" + esc(x.salon || x.camara) + '</td><td class="n hide-sm">' +
          nf0.format(n(x.mesas_ocupadas)) + '</td><td class="n hide-sm">' + nf0.format(n(x.mesas_con_cuenta)) + '</td><td class="n"><span class="pill warn">! ' + nf0.format(n(x.diferencia)) + "</span>" +
          '<small class="show-sm muted" style="white-space:normal;margin-top:2px">' + nf0.format(n(x.mesas_ocupadas)) + " ocupadas, " + nf0.format(n(x.mesas_con_cuenta)) + " con cuenta</small></td>" +
          '<td class="hide-sm muted">' + esc(x.resumen || "") + "</td><td>" +
          (x.foto ? '<button type="button" class="small" style="white-space:nowrap" data-camfoto="' + i + '">Ver foto</button>' : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="muted" style="margin:6px 0 0">' + (tot > xs.length ? "Las " + xs.length + " más recientes de " + nf0.format(tot) + ". " : "") +
      "Puede ser normal si se acaban de sentar o si la cámara no ve todas las mesas: compáralo con la foto (se guarda 7 días).</p>";
  }
  $("camBody").addEventListener("click", function (e) {
    var b = e.target.closest("[data-camfoto]"); if (!b || !S.d) return;
    var x = (S.d.sin_cuenta || [])[Number(b.dataset.camfoto)]; if (!x || !x.foto) return;
    b.disabled = true;
    sb.storage.from("camaras").createSignedUrl(x.foto, 300).then(function (r) {
      b.disabled = false; if (r.error) throw r.error;
      $("camFotoTit").textContent = (x.salon || x.camara) + " · " + dia(x.dia) + " " + x.hora;
      $("camFotoImg").src = r.data.signedUrl; $("camFotoDlg").showModal();
    }).catch(function (err) { b.disabled = false; fail(err); });
  });
  $("camFotoX").addEventListener("click", function () { $("camFotoDlg").close(); $("camFotoImg").removeAttribute("src"); });

  // Qué cámaras entran y cada cuánto se revisan solas (nada se enciende sin que el dueño lo elija)
  function pie(cams) {
    if (!cams.length) return '<p class="muted" style="margin:12px 0 0">Todavía no hay cámaras del salón ni de la cocina.</p>';
    var desc = cams.map(function (c) {
      return "<b>" + esc(c.nombre) + "</b> (" + (c.area === "cocina" ? "pase de cocina" : c.salon ? "salón " + esc(c.salon) + (n(c.mesas_total) ? ", " + mesas(n(c.mesas_total)) : "") : "salón, sin mesas en la caja con ese nombre") +
        (c.revisar_cada_min ? " · se revisa sola cada " + nf0.format(n(c.revisar_cada_min)) + " min con la caja abierta" : "") + ")";
    });
    var apagadas = cams.every(function (c) { return !c.revisar_cada_min; });
    return '<p class="muted" style="margin:14px 0 0">Cámaras: ' + desc.join(" · ") + "." + (apagadas ? " La revisión automática está apagada en todas: solo hay lecturas cuando le pides a Nex que mire." : "") + "</p>";
  }

  $("camRefresh").addEventListener("click", load);
  // Se carga al abrir la pestaña (también si Gestión la abrió sola al entrar, por ser la última usada).
  function maybeLoad() { if (!panel.hidden && G.ready()) load(); }
  document.getElementById("tabs").addEventListener("click", function (e) {
    if (e.target.closest('button[data-tab="camaras"]')) setTimeout(maybeLoad, 0);
  });
  G.onReady.push(maybeLoad);
  maybeLoad();
})();
