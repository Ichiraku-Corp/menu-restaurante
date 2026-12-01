// Ayuda para las pruebas (no es una prueba): contraste de cada texto visible contra su fondo sólido, como lo midió la
// auditoría del 30/11 (WCAG: 4,5:1 la letra chica y 3:1 la grande, de 24 px o de 18,66 px en negrita). Se usa con
// page.evaluate(medirContraste, { rosa: true }): con rosa, solo cuenta lo que lleva el rosa de marca #EA5BA6
// (letra rosada, o letra sobre un fondo rosado). Los títulos con borde de letra (tipo sticker) no cuentan.
"use strict";
function medirContraste(op) {
  op = op || {};
  const rgb = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: a[0], g: a[1], b: a[2], a: a.length > 3 ? a[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const fondo = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n), c = rgb(s.backgroundColor);
      if (s.backgroundImage !== "none" && !/radial-gradient/.test(s.backgroundImage) && n !== document.body) return c && c.a > 0.9 ? c : null;
      if (c && c.a > 0.9) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
  const esRosa = (c) => c && c.r === 234 && c.g === 91 && c.b === 166;
  const malos = [];
  document.querySelectorAll("body *").forEach((e) => {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
    const s = getComputedStyle(e); if (s.visibility === "hidden" || +s.opacity === 0) return;
    if (e.closest("[hidden], .hidden, dialog:not([open]), .waiter:not(.show)")) return;
    if (parseFloat(s.webkitTextStrokeWidth) > 1) return;
    const c = rgb(s.color), f = fondo(e); if (!c || !f) return;
    if (op.rosa && !esRosa(c) && !esRosa(f)) return;
    const k = ratio(c, f), px = parseFloat(s.fontSize), peso = parseInt(s.fontWeight, 10), grande = px >= 24 || (px >= 18.66 && peso >= 700);
    if (k < (grande ? 3 : 4.5)) malos.push(e.textContent.trim().replace(/\s+/g, " ").slice(0, 30) + " (" + k.toFixed(1) + ":1, " + px + " px)");
  });
  return [...new Set(malos)];
}
module.exports = { medirContraste };
