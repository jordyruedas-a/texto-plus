// Guarda las versiones preparadas de un caso (para depurar): node pruebas/banco/ver.js id [escala]
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
const { CASOS } = require('./casos');
const RAIZ = path.resolve(__dirname, '../..');
(async () => {
  const caso = CASOS.find((c) => c.id === process.argv[2]);
  const HARNESS = fs.readFileSync(path.join(__dirname, 'banco.js'), 'utf8').match(/const HARNESS = `([\s\S]*?)`;/)[1];
  const s = await new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(HARNESS); } const f = u.startsWith('/demo/') ? path.join(RAIZ, 'pruebas', u) : path.join(RAIZ, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'image/jpeg' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: Number(process.argv[3] || 1) });
  await p.goto(`http://127.0.0.1:${s.address().port}/`);
  await p.waitForFunction(() => typeof OCR !== 'undefined');
  await p.evaluate(({ css, html, crudo, tipo }) => { const d = document.createElement('div'); d.id = 'caso'; d.style.cssText = css + ';display:inline-block'; if (crudo || /<|&/.test(html) && tipo !== 'codigo') d.innerHTML = html; else d.textContent = html; document.getElementById('zona').appendChild(d); return document.fonts.ready; }, caso);
  const b = await p.locator('#caso').boundingBox();
  const m = caso.ajustado ? 0 : 6;
  const png = await p.screenshot({ clip: { x: b.x - m, y: b.y - m, width: b.width + 2 * m, height: b.height + 2 * m } });
  fs.writeFileSync(path.join(__dirname, `ver-${caso.id}-orig.png`), png);
  const r = await p.evaluate(async ({ src, codigo }) => {
    const bmp = await OCR._cargar(src); const prep = IMAGEN.preparar(bmp, codigo);
    return prep.variantes.map(([n, f]) => { const c = f(); return c ? { n, url: c.toDataURL(), w: c.width, h: c.height, al: c.altoLetra } : { n }; });
  }, { src: 'data:image/png;base64,' + png.toString('base64'), codigo: caso.tipo === 'codigo' });
  for (const v of r) { console.log(v.n, v.w, v.h, v.al); if (v.url) fs.writeFileSync(path.join(__dirname, `ver-${caso.id}-${v.n}.png`), Buffer.from(v.url.split(',')[1], 'base64')); }
  await nav.close(); s.close();
})();
