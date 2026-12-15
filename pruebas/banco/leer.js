// Lee una imagen con el lector real: node pruebas/banco/leer.js imagen.png [codigo]
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
const RAIZ = path.resolve(__dirname, '../..');
(async () => {
  const HARNESS = fs.readFileSync(path.join(__dirname, 'banco.js'), 'utf8').match(/const HARNESS = `([\s\S]*?)`;/)[1];
  const s = await new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(HARNESS); } const f = path.join(RAIZ, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'application/wasm' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage();
  p.on('console', (m) => /VARIANTE/.test(m.text()) && console.log('   · ' + m.text()));
  await p.goto(`http://127.0.0.1:${s.address().port}/`);
  await p.waitForFunction(() => typeof OCR !== 'undefined');
  await p.evaluate(() => { globalThis.DEPURAR = 1; });
  for (const f of process.argv.slice(2).filter((x) => x !== 'codigo')) {
    const r = await p.evaluate(({ src, codigo }) => OCR.extraer(src, 'auto', null, { codigo }), { src: 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'), codigo: process.argv.includes('codigo') });
    console.log(path.basename(f), JSON.stringify(r));
  }
  await nav.close(); s.close();
})();
