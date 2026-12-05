// Prueba de punta a punta en Chromium con la extensión cargada.
// Abre pruebas/demo, dispara Texto+ como si se hubiera hecho clic en el botón, arrastra un
// rectángulo sobre cada zona (video, párrafo, imagen, japonés, ruso, árabe) y compara el texto.
// Uso: node pruebas/chrome.js [carpeta para fotos]
// Variables: CHROMIUM=<ruta a chrome.exe> (opcional), ESCALA=2 para simular pantalla de alta densidad.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');
const { CHROMIUM, CASOS, parecido, servidor, copiaDePrueba } = require('./comun');

const FOTOS = process.argv[2];
const ESCALA = Number(process.env.ESCALA || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const ext = copiaDePrueba();
  const srv = await servidor(path.resolve(__dirname, 'demo'));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'textoplus-perfil-'));
  const ctx = await chromium.launchPersistentContext(perfil, {
    executablePath: CHROMIUM, headless: true, viewport: { width: 1280, height: 860 }, deviceScaleFactor: ESCALA,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--autoplay-policy=no-user-gesture-required'],
  });
  let fallas = 0;
  try {
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    const pagina = ctx.pages()[0] || await ctx.newPage();
    await pagina.goto(base);
    await pagina.waitForFunction(() => document.getElementById('video').currentTime > 0.5);

    for (const caso of CASOS) {
      await pagina.bringToFront();
      const caja = await pagina.locator('#' + caso.id).boundingBox();
      const r = caso.recorte
        ? { x: caja.x + 4, y: caja.y + caja.height * caso.recorte.y, w: caja.width - 8, h: caja.height * caso.recorte.h }
        : { x: caja.x - 6, y: caja.y - 6, w: caja.width + 12, h: caja.height + 12 };
      const t0 = Date.now();
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        await iniciar(tab);
      });
      await sleep(400);
      const nueva = ctx.waitForEvent('page');
      await pagina.mouse.move(r.x, r.y);
      await pagina.mouse.down();
      await pagina.mouse.move(r.x + r.w * 0.7, r.y + r.h * 0.8, { steps: 6 });
      await pagina.mouse.move(r.x + r.w, r.y + r.h, { steps: 4 });
      await pagina.mouse.up();
      const res = await nueva;
      await res.waitForFunction(() => document.body.dataset.listo === '1' || document.body.dataset.listo === 'error', null, { timeout: 180000 });
      const texto = await res.locator('#salida').inputValue();
      const chip = await res.locator('#chip-idioma').textContent();
      const conf = await res.locator('#chip-conf').textContent();
      const p = Math.max(...caso.esperado.map((e) => parecido(texto, e)));
      const ok = p >= 0.85;
      if (!ok) fallas++;
      console.log(`${ok ? 'OK ' : 'MAL'} ${caso.id.padEnd(6)} ${(p * 100).toFixed(0).padStart(3)}%  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${chip} · ${conf}\n      ${texto.replace(/\n/g, ' ⏎ ')}`);
      if (FOTOS && ['video', 'cartel', 'ja'].includes(caso.id)) {
        await res.screenshot({ path: path.join(FOTOS, `resultado-${caso.id}.png`) });
      }
      await res.close();
    }

    // Foto del selector a mitad del arrastre (al final: la foto de Playwright altera las capturas siguientes).
    if (FOTOS) {
      await pagina.bringToFront();
      const caja = await pagina.locator('#video').boundingBox();
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        await iniciar(tab);
      });
      await sleep(400);
      await pagina.mouse.move(caja.x + 60, caja.y + caja.height * 0.8);
      await pagina.mouse.down();
      await pagina.mouse.move(caja.x + caja.width - 60, caja.y + caja.height * 0.95, { steps: 6 });
      await pagina.screenshot({ path: path.join(FOTOS, 'seleccion.png') });
      await pagina.keyboard.press('Escape');
      await pagina.mouse.up();
    }

    // Abrir una imagen desde el disco en la página de resultado.
    const res = await ctx.newPage();
    const id = new URL(sw.url()).host;
    await res.goto(`chrome-extension://${id}/resultado.html`);
    await res.waitForFunction(() => document.body.dataset.listo === 'vacio');
    if (FOTOS) await res.screenshot({ path: path.join(FOTOS, 'vacio.png') });
    await res.locator('#archivo').setInputFiles(path.resolve(__dirname, 'demo/cartel.jpg'));
    await res.waitForFunction(() => document.body.dataset.listo === '1', null, { timeout: 120000 });
    const t = await res.locator('#salida').inputValue();
    const p = parecido(t, CASOS[2].esperado[0]);
    if (p < 0.85) fallas++;
    console.log(`${p >= 0.85 ? 'OK ' : 'MAL'} archivo ${(p * 100).toFixed(0)}%  ${await res.locator('#chip-idioma').textContent()}`);

    // Página protegida del navegador: debe abrir el resultado con el aviso.
    await pagina.goto('chrome://version');
    const nueva = ctx.waitForEvent('page');
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      await iniciar(tab);
    });
    const av = await nueva;
    await av.waitForLoadState();
    // Según el navegador, o no deja fotografiarla (aviso) o no deja dibujar encima (se lee la pantalla entera).
    await av.waitForFunction(() => document.body.dataset.listo, null, { timeout: 120000 });
    const aviso = await av.locator('#aviso').isVisible();
    const entera = await av.locator('#vista').isVisible();
    if (!aviso && !entera) fallas++;
    console.log(`${aviso || entera ? 'OK ' : 'MAL'} página protegida: ${aviso ? 'muestra aviso' : entera ? 'lee la pantalla entera' : 'nada'}`);
  } finally {
    await ctx.close();
    srv.close();
  }
  console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallas ? 1 : 0);
})();
