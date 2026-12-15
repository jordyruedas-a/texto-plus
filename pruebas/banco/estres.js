// Pruebas para romper el lector: entradas raras, imágenes enormes, lecturas a la vez, apagado por inactividad.
// Uso: node pruebas/banco/estres.js
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
const RAIZ = path.resolve(__dirname, '../..');
const HARNESS = fs.readFileSync(path.join(__dirname, 'banco.js'), 'utf8').match(/const HARNESS = `([\s\S]*?)`;/)[1];

(async () => {
  const srv = await new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(HARNESS); } const f = u.startsWith('/demo/') ? path.join(RAIZ, 'pruebas', u) : path.join(RAIZ, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'image/jpeg' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage({ viewport: { width: 1920, height: 1080 } });
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  if (process.env.VER) p.on('console', (m) => /VARIANTE/.test(m.text()) && console.log('   · ' + m.text()));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  if (process.env.VER) await p.evaluate(() => { globalThis.DEPURAR = 1; });
  await p.waitForFunction(() => typeof OCR !== 'undefined');
  let fallas = 0;
  const caso = async (nombre, fn, revisar) => {
    if (process.env.FILTRO && !new RegExp(process.env.FILTRO).test(nombre)) return;
    const t0 = Date.now();
    let r;
    try { r = await p.evaluate(fn); } catch (e) { r = { excepcion: e.message.split('\n')[0] }; }
    const ok = revisar(r);
    if (!ok) fallas++;
    console.log(`${ok ? 'OK ' : 'MAL'} ${nombre.padEnd(34)} ${String(Date.now() - t0).padStart(6)} ms  ${JSON.stringify(r).slice(0, 140)}`);
  };
  // Lienzo de prueba → dataURL.
  await p.evaluate(() => {
    globalThis.img = (w, h, pintar, tipo = 'image/png') => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); pintar(g, w, h); return c.toDataURL(tipo, 0.6); };
    globalThis.leer = async (src, codigo = false) => { const r = await OCR.extraer(src, 'auto', null, { codigo }); return { texto: r.texto, conf: r.confianza, idioma: r.idioma }; };
    globalThis.parrafo = (g, w, h, tam = 16, fondo = '#fff', tinta = '#111') => {
      g.fillStyle = fondo; g.fillRect(0, 0, w, h); g.fillStyle = tinta; g.font = `${tam}px Segoe UI`;
      const t = 'El lector debe aguantar pantallas completas con mucho texto sin trabarse ni gastar memoria de más.';
      for (let y = tam * 1.5, i = 0; y < h - tam; y += tam * 1.5, i++) g.fillText(`${i + 1}. ${t}`, 20, y);
    };
  });

  await caso('1x1 píxel', () => leer(img(1, 1, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); })), (r) => r.texto === '' && !r.excepcion);
  await caso('2x300 (franja)', () => leer(img(300, 2, (g) => { g.fillStyle = '#888'; g.fillRect(0, 0, 300, 2); })), (r) => !r.excepcion);
  await caso('blanco liso 800x600', () => leer(img(800, 600, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 600); })), (r) => r.texto === '');
  await caso('negro liso', () => leer(img(500, 300, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 500, 300); })), (r) => r.texto === '');
  await caso('transparente', () => leer(img(400, 200, () => {})), (r) => r.texto === '' && !r.excepcion);
  await caso('ruido aleatorio 800x600', () => leer(img(800, 600, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); })), (r) => !r.excepcion && r.texto.length < 40);
  await caso('foto sin texto (degradados)', () => leer(img(900, 500, (g, w, h) => { const gr = g.createRadialGradient(300, 200, 10, 400, 250, 500); gr.addColorStop(0, '#fc6'); gr.addColorStop(1, '#246'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = `hsl(${i * 12},60%,50%)`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 0, 7); g.fill(); } })), (r) => !r.excepcion && r.texto.length < 30);
  await caso('JPEG con texto (calidad baja)', () => leer(img(700, 120, (g, w, h) => parrafo(g, w, h, 18), 'image/jpeg')), (r) => /lector debe aguantar/.test(r.texto));
  await caso('pantalla completa 1920x1080 texto', () => leer(img(1920, 1080, (g, w, h) => parrafo(g, w, h, 15))), (r) => (r.texto.match(/aguantar/g) || []).length >= 40);
  await caso('enorme 5000x3000 (se reduce)', () => leer(img(5000, 3000, (g, w, h) => parrafo(g, w, h, 60))), (r) => !r.excepcion && /aguantar/.test(r.texto));
  await caso('tema oscuro pantalla completa', () => leer(img(1600, 900, (g, w, h) => parrafo(g, w, h, 14, '#121212', '#ddd'))), (r) => (r.texto.match(/aguantar/g) || []).length >= 30);
  await caso('código vacío (modo código, blanco)', () => leer(img(300, 200, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 200); }), true), (r) => r.texto === '' && !r.excepcion);
  await caso('código una sola llave', () => leer(img(80, 60, (g) => { g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, 80, 60); g.fillStyle = '#ddd'; g.font = '20px Consolas'; g.fillText('}', 30, 38); }), true), (r) => !r.excepcion);
  await caso('código sin sangría una línea', () => leer(img(500, 50, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 500, 50); g.fillStyle = '#000'; g.font = '16px Consolas'; g.fillText('const x = foo_bar(1, 2);', 10, 30); }), true), (r) => r.texto === 'const x = foo_bar(1, 2);');
  await caso('dataURL roto', () => OCR.extraer('data:image/png;base64,AAAA', 'auto').then(() => 'sin error', (e) => 'error: ' + e.message), (r) => /^error/.test(r));
  await caso('3 lecturas a la vez', () => Promise.all([1, 2, 3].map((n) => leer(img(500, 60, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 500, 60); g.fillStyle = '#000'; g.font = '22px Arial'; g.fillText(`Lectura numero ${n} lista`, 10, 38); })))).then((v) => v.map((x) => x.texto)),
    (r) => Array.isArray(r) && r.every((t, i) => t === `Lectura numero ${i + 1} lista`));
  await caso('texto + código intercalados', async () => { const a = await leer(img(400, 50, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 50); g.fillStyle = '#000'; g.font = '20px Arial'; g.fillText('Hola mundo', 10, 32); })); const b = await leer(img(400, 50, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 50); g.fillStyle = '#000'; g.font = '18px Consolas'; g.fillText('x = 1', 10, 32); }), true); const c = await leer(img(400, 50, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 50); g.fillStyle = '#000'; g.font = '20px Arial'; g.fillText('Adios mundo', 10, 32); })); return [a.texto, b.texto, c.texto]; },
    (r) => r[0] === 'Hola mundo' && r[1] === 'x = 1' && r[2] === 'Adios mundo');
  // Tiempo solo de la limpieza (sin el lector), imagen de pantalla completa.
  await caso('limpieza 1920x1080 (sin lector)', async () => { const src = img(1920, 1080, (g, w, h) => parrafo(g, w, h, 15)); const bmp = await createImageBitmap(await (await fetch(src)).blob()); const t0 = performance.now(); const prep = IMAGEN.preparar(bmp, false); const t1 = performance.now(); prep.variantes[0][1](); const t2 = performance.now(); prep.variantes[1][1](); return { analizar: Math.round(t1 - t0), limpia: Math.round(t2 - t1), global: Math.round(performance.now() - t2) }; },
    (r) => r.analizar + r.limpia < 2500);
  console.log(errores.length ? 'ERRORES DE PÁGINA: ' + errores.join(' | ') : 'sin errores de página');
  console.log(fallas ? `${fallas} PRUEBA(S) FALLARON` : 'TODAS LAS PRUEBAS DE ESTRÉS PASARON');
  await nav.close(); srv.close();
  process.exit(fallas ? 1 : 0);
})();
