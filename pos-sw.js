// Caja sin internet al recargar (auditoría 31/12): la tablet abierta desde la página de internet no guardaba nada y, sin
// conexión, al recargar salía la página de error de Chrome: ya no se llegaba al botón «Seguir por la laptop».
// Este service worker solo atiende la caja (pos.html y lo que ella pide del sitio) y solo en la página de internet (https).
//  · pos.html: primero la red. Si contesta en 5 s, esa (nunca una copia vieja cuando la red contesta) y se guarda; si no
//    contesta o no hay red, la última copia. Una versión nueva del sitio llega así con la primera recarga con internet.
//  · Programas y estilos con versión (?v=…) y vendor/: primero la copia. Cada versión es otra dirección: nunca queda vieja.
//  · Lo demás del sitio (imágenes, config.js, el manifiesto): la copia si la hay, y por detrás se pide la de la red para la
//    próxima vez (sin copia, la red).
//  · Supabase, Sentry y lo que no es GET pasan directo, sin tocarse.
// Lo que no contesta se corta (a los 5 s; lo que se pide por detrás, a los 15 s): una red trancada no deja la tablet esperando.
"use strict";
const CACHE = "caja-v1", ESPERA_MS = 5000, FONDO_MS = 15000;
const PAGINA = new URL("pos.html", self.registration.scope).href;
const conVersion = (u) => /[?&]v=[0-9a-f]{6,}/.test(u.search) || /\/vendor\//.test(u.pathname);
// Lo que pide pos.html (src y href del sitio)
function deLaPagina(html) {
  const out = new Set();
  for (const m of String(html).matchAll(/(?:src|href)="([^"#:]+)"/g)) out.add(new URL(m[1], PAGINA).href);
  return out;
}
// Con una pos.html nueva se borran de la copia los programas y estilos con versión que ella ya no pide (versiones viejas)
async function limpiar(c, html) {
  const usa = deLaPagina(html);
  for (const r of await c.keys()) { const u = new URL(r.url); if (conVersion(u) && !usa.has(u.href)) await c.delete(r); }
}
// fetch que se corta a los ms (y libera la conexión)
function pedir(url, init, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  return fetch(url, Object.assign({}, init || {}, { signal: ctl.signal })).finally(() => clearTimeout(t));
}
// Lo que piden los estilos (fuentes e imágenes de url(…)), del sitio
function deLosEstilos(css, base) {
  const out = new Set();
  for (const m of String(css).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    if (/^(data|https?|blob):/i.test(m[1])) continue;
    const u = new URL(m[1], base); if (u.origin === self.location.origin) out.add(u.href);
  }
  return out;
}
// Al instalar se guarda la página con lo que pide ella y lo que piden sus estilos: así la primera recarga sin red ya abre entera
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const r = await pedir(PAGINA, { cache: "no-store" }, FONDO_MS);
    if (!r.ok) return;
    const c = await caches.open(CACHE), html = await r.clone().text(), extra = new Set();
    await c.put(PAGINA, r);
    const guardar = (u) => pedir(u, {}, FONDO_MS).then(async (x) => {
      if (!x.ok) return;
      if (/\.css(\?|$)/.test(u)) deLosEstilos(await x.clone().text(), u).forEach((v) => extra.add(v));
      await c.put(u, x);
    }).catch(() => null);
    await Promise.all([...deLaPagina(html)].map(guardar));
    await Promise.all([...extra].map(guardar));
  })().catch(() => { /* sin red al instalar: se guarda al usarla */ }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^caja-/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
async function pagina(req) {
  const c = await caches.open(CACHE), copia = await c.match(PAGINA);
  try {
    // Con copia, la red tiene 5 s; sin copia, se espera lo que haga falta
    const r = await pedir(req.url, { cache: "no-store", credentials: "same-origin" }, copia ? ESPERA_MS : 120000);
    if (r.ok) { const html = await r.clone().text(); await c.put(PAGINA, r.clone()); limpiar(c, html).catch(() => {}); return r; }
    return copia || r;
  } catch (e) {
    if (copia) return copia;
    throw e;
  }
}
async function primeroCopia(req) {
  const c = await caches.open(CACHE), copia = await c.match(req);
  if (copia) return copia;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone()).catch(() => {});
  return r;
}
async function copiaYRed(e, req) {
  const c = await caches.open(CACHE), copia = await c.match(req);
  const red = pedir(req, {}, copia ? FONDO_MS : ESPERA_MS).then((r) => { if (r.ok) return c.put(req, r.clone()).then(() => r); return r; });
  if (copia) { e.waitUntil(red.catch(() => null)); return copia; }
  return red;
}
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (req.mode === "navigate" || u.origin + u.pathname === PAGINA) { e.respondWith(pagina(req)); return; }
  e.respondWith(conVersion(u) ? primeroCopia(req) : copiaYRed(e, req));
});
