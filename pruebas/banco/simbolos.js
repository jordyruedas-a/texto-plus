// Muestra palabras y letras (con cajas) que devuelve el lector para una imagen: node simbolos.js img.png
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
  const r = await p.evaluate(async (src) => {
    const w = await Tesseract.createWorker('eng', 1, { workerPath: chrome.runtime.getURL('lib/worker.min.js'), corePath: chrome.runtime.getURL('lib/core'), workerBlobURL: false, legacyCore: true, legacyLang: false }, { load_system_dawg: '0', load_freq_dawg: '0' });
    await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_blacklist: '©®™¢£¥§¶°±µ¬¦' });
    const { data } = await w.recognize(src, {}, { text: true, blocks: true });
    const out = [JSON.stringify(OCR._armarCodigo(data, null))];
    for (const b of data.blocks) for (const pa of b.paragraphs) for (const l of pa.lines) out.push(l.words.map((x) => x.text + '[' + (x.symbols || []).map((y) => y.text + '@' + Math.round((y.bbox.x0 + y.bbox.x1) / 2)).join(' ') + ']').join('  '));
    return out;
  }, 'data:image/png;base64,' + fs.readFileSync(process.argv[2]).toString('base64'));
  console.log(r.join('\n'));
  await nav.close(); s.close();
})();
