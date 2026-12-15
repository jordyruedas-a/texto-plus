// Banco de precisión del lector (ocr.js real, en Chromium): fotografía cada caso de casos.js
// a la escala de pantalla indicada y mide qué tan bien lo lee.
// Uso: node pruebas/banco/banco.js [escala=1] [filtro]     SALIDA=archivo.json para guardar resultados.
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
const { CASOS } = require('./casos');

const ESCALA = Number(process.argv[2] || 1);
const FILTRO = process.argv[3] ? new RegExp(process.argv[3]) : null;
const RAIZ = path.resolve(__dirname, '../..');

const HARNESS = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">
<div id="zona" style="position:absolute;left:40px;top:40px"></div>
<script>globalThis.chrome = { runtime: { getURL: (p) => location.origin + '/extension/' + p } };</script>
<script src="/extension/lib/tesseract.min.js"></script><script src="/extension/idiomas.js"></script><script src="/extension/imagen.js"></script><script src="/extension/ocr.js"></script>`;

function servidor() {
  const tipos = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8' };
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(HARNESS); }
      const f = u.startsWith('/demo/') ? path.join(RAIZ, 'pruebas', u) : path.join(RAIZ, u);
      if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}

function distancia(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// Texto: se compara letra por letra (con puntuación y acentos), los saltos de renglón cuentan como espacio.
const plano = (s) => s.normalize('NFC').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
function puntuar(caso, leido) {
  if (caso.tipo === 'codigo') {
    const e = caso.esperado.split('\n'), l = leido.replace(/\s+$/, '').split('\n');
    let iguales = 0;
    e.forEach((x, i) => { if (l[i] === x) iguales++; });
    const cer = distancia(leido.trim(), caso.esperado.trim()) / caso.esperado.length;
    return { precision: 1 - cer, renglones: `${iguales}/${e.length}` };
  }
  const a = plano(caso.esperado), b = plano(leido);
  return { precision: Math.max(0, 1 - distancia(b, a) / a.length) };
}

(async () => {
  const srv = await servidor();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const nav = await chromium.launch({ executablePath: CHROMIUM, headless: true });
  const pagina = await nav.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: ESCALA });
  pagina.on('pageerror', (e) => console.log('ERROR página:', e.message));
  if (process.env.VER) pagina.on('console', (m) => console.log('   · ' + m.text()));
  await pagina.goto(base);
  if (process.env.VER) await pagina.evaluate(() => { globalThis.DEPURAR = 1; });
  await pagina.waitForFunction(() => typeof OCR !== 'undefined');
  const resultados = [];
  for (const caso of CASOS.filter((c) => !FILTRO || FILTRO.test(c.id))) {
    await pagina.evaluate(({ css, html, crudo, tipo }) => {
      const z = document.getElementById('zona');
      z.innerHTML = '';
      const d = document.createElement('div');
      d.id = 'caso';
      d.style.cssText = css + ';display:inline-block';
      if (crudo || /<|&/.test(html) && tipo !== 'codigo') d.innerHTML = html; else d.textContent = html;
      z.appendChild(d);
      return document.fonts.ready;
    }, caso);
    await pagina.waitForTimeout(150);
    const caja = await pagina.locator('#caso').boundingBox();
    const m = caso.ajustado ? 0 : 6; // margen de un recorte hecho a mano
    const png = await pagina.screenshot({ clip: { x: caja.x - m, y: caja.y - m, width: caja.width + 2 * m, height: caja.height + 2 * m } });
    const t0 = Date.now();
    const r = await pagina.evaluate(async ({ src, codigo }) => {
      try { return await OCR.extraer(src, 'auto', null, { codigo }); } catch (e) { return { texto: '', error: String(e) }; }
    }, { src: 'data:image/png;base64,' + png.toString('base64'), codigo: caso.tipo === 'codigo' });
    const ms = Date.now() - t0;
    const p = puntuar(caso, r.texto || '');
    resultados.push({ id: caso.id, tipo: caso.tipo, ms, ...p, leido: r.texto, error: r.error });
    const marca = p.precision >= 0.995 ? 'OK ' : p.precision >= 0.95 ? '~  ' : 'MAL';
    console.log(`${marca} ${caso.id.padEnd(14)} ${(p.precision * 100).toFixed(1).padStart(5)}%  ${String(ms).padStart(5)} ms ${p.renglones || ''}${r.error ? '  ' + r.error : ''}`);
    if (p.precision < 0.995 || process.env.VER) console.log('     ' + JSON.stringify(r.texto));
  }
  const media = (k) => resultados.reduce((s, x) => s + x[k], 0) / resultados.length;
  const perf = resultados.filter((x) => x.precision >= 0.995).length;
  console.log(`\nESCALA ${ESCALA}: precisión media ${(media('precision') * 100).toFixed(1)}%  perfectos ${perf}/${resultados.length}  tiempo medio ${Math.round(media('ms'))} ms`);
  if (process.env.SALIDA) fs.writeFileSync(process.env.SALIDA, JSON.stringify(resultados, null, 1));
  await nav.close();
  srv.close();
})();
