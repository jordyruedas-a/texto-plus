const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
const RAIZ = path.resolve(__dirname, '../..');
(async () => {
  const HARNESS = fs.readFileSync(path.join(__dirname, 'banco.js'), 'utf8').match(/const HARNESS = `([\s\S]*?)`;/)[1];
  const s = await new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(HARNESS); } const f = path.join(RAIZ, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'application/wasm' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage();
  await p.goto(`http://127.0.0.1:${s.address().port}/`);
  await p.waitForFunction(() => typeof OCR !== 'undefined');
  const r = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 5000; c.height = 3000; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 5000, 3000); g.fillStyle = '#111'; g.font = '60px Segoe UI';
    for (let y = 90, i = 0; y < 3000 - 60; y += 90, i++) g.fillText(`${i + 1}. El lector debe aguantar pantallas completas con mucho texto sin trabarse ni gastar memoria de más.`, 20, y);
    const v = IMAGEN.preparar(await createImageBitmap(c), false).variantes[0][1]();
    const w = await Tesseract.createWorker('spa+eng', 1, { workerPath: chrome.runtime.getURL('lib/worker.min.js'), corePath: chrome.runtime.getURL('lib/core'), workerBlobURL: false, legacyCore: true, legacyLang: false });
    const out = {};
    for (const [n, prm] of [['3v0', { tessedit_pageseg_mode: '3', textord_tabfind_vertical_text: '0' }], ['3vratio', { tessedit_pageseg_mode: '3', textord_tabfind_vertical_text: '0', textord_tabfind_vertical_text_ratio: '0' }], ['4', { tessedit_pageseg_mode: '4' }], ['6', { tessedit_pageseg_mode: '6' }]]) {
      await w.setParameters(prm); const t0 = performance.now(); const { data } = await w.recognize(v); out[n] = [Math.round(performance.now() - t0), data.confidence, data.text.slice(0, 90)];
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await nav.close(); s.close();
})();
