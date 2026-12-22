// Servidor estático mínimo para pruebas: sirve <dir> en http://localhost:<puerto>.
// Si existe <archivo>.gz y el navegador acepta gzip, lo manda comprimido (como haría el hosting real).
const http = require('http'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2] || '.'), port = +(process.argv[3] || 8080);
const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.pck':'application/octet-stream',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.css':'text/css','.gz':'application/gzip','.bin':'application/octet-stream'};
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(dir, p);
  if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
  const h = {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store'};
  let real = f;
  if (/gzip/.test(req.headers['accept-encoding'] || '') && fs.existsSync(f + '.gz') && !process.env.SIN_GZ) { real = f + '.gz'; h['Content-Encoding'] = 'gzip'; }
  h['Content-Length'] = fs.statSync(real).size;
  res.writeHead(200, h); fs.createReadStream(real).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('sirviendo', dir, 'en', port));
