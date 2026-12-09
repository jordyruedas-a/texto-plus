// Prueba de punta a punta en Chromium con la extensión cargada.
// Abre pruebas/demo, dispara Texto+ como si se hubiera hecho clic en el botón, arrastra un
// rectángulo sobre cada zona (video, párrafo, imagen, japonés, ruso, árabe), compara el texto
// leído y comprueba que quedó en el portapapeles, sin abrir pestañas.
// Uso: node pruebas/chrome.js [carpeta para fotos]
// Variables: CHROMIUM=<ruta a chrome.exe> (opcional), ESCALA=2 para simular pantalla de alta densidad.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');
const { CHROMIUM, CASOS, CASOS_CODIGO, parecido, servidor, copiaDePrueba } = require('./comun');

const FOTOS = process.argv[2];
const ESCALA = Number(process.env.ESCALA || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = await servidor(path.resolve(__dirname, 'demo'));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const ext = copiaDePrueba(base + 'informe');
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'textoplus-perfil-'));
  const ctx = await chromium.launchPersistentContext(perfil, {
    executablePath: CHROMIUM, headless: true, viewport: { width: 1280, height: 860 }, deviceScaleFactor: ESCALA,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--autoplay-policy=no-user-gesture-required'],
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.replace(/\/$/, '') });
  let fallas = 0;
  const activar = (sw) => sw.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    await iniciar(tab);
  });
  try {
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    const pagina = ctx.pages()[0] || await ctx.newPage();
    await pagina.goto(base);
    await pagina.waitForFunction(() => document.getElementById('video').currentTime > 0.5);

    for (const caso of process.env.SOLO === 'codigo' ? [] : CASOS) {
      const caja = await pagina.locator('#' + caso.id).boundingBox();
      const r = caso.recorte
        ? { x: caja.x + 4, y: caja.y + caja.height * caso.recorte.y, w: caja.width - 8, h: caja.height * caso.recorte.h }
        : { x: caja.x - 6, y: caja.y - 6, w: caja.width + 12, h: caja.height + 12 };
      await pagina.evaluate(() => navigator.clipboard.writeText('')); // portapapeles vacío
      const t0 = Date.now();
      await activar(sw);
      await sleep(400);
      await pagina.mouse.move(r.x, r.y);
      await pagina.mouse.down();
      await pagina.mouse.move(r.x + r.w * 0.7, r.y + r.h * 0.8, { steps: 6 });
      await pagina.mouse.move(r.x + r.w, r.y + r.h, { steps: 4 });
      await pagina.mouse.up();
      const datos = await srv.informe();
      await sleep(300);
      const copiado = (await pagina.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
      const p = Math.max(...caso.esperado.map((e) => parecido(datos.t, e)));
      const ok = p >= 0.85 && copiado === datos.t;
      if (!ok) fallas++;
      console.log(`${ok ? 'OK ' : 'MAL'} ${caso.id.padEnd(6)} ${(p * 100).toFixed(0).padStart(3)}%  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${datos.idioma} · ${datos.conf}%  portapapeles: ${copiado === datos.t ? 'sí' : 'NO'}\n      ${datos.t.replace(/\n/g, ' ⏎ ')}`);
    }
    const pestañas = ctx.pages().length;
    if (pestañas !== 1) fallas++;
    console.log(`${pestañas === 1 ? 'OK ' : 'MAL'} pestañas abiertas: ${pestañas}`);

    // Modo Código: la sangría y los renglones vacíos tienen que salir idénticos.
    await pagina.goto(base + 'codigo.html');
    await sw.evaluate(() => chrome.storage.local.set({ codigo: true }));
    for (const caso of CASOS_CODIGO) {
      const caja = await pagina.locator('#' + caso.id).boundingBox();
      const t0 = Date.now();
      await activar(sw);
      await sleep(400);
      await pagina.mouse.move(caja.x + 2, caja.y + 2);
      await pagina.mouse.down();
      await pagina.mouse.move(caja.x + caja.width - 2, caja.y + caja.height - 2, { steps: 8 });
      await pagina.mouse.up();
      const datos = await srv.informe();
      const sangrias = (t) => t.split('\n').map((l) => (l.trim() ? l.match(/^ */)[0].length : '·')).join(',');
      const p = parecido(datos.t, caso.esperado);
      const ok = p >= 0.9 && sangrias(datos.t) === sangrias(caso.esperado);
      if (!ok) fallas++;
      console.log(`${ok ? 'OK ' : 'MAL'} código ${caso.id.padEnd(3)} ${(p * 100).toFixed(0).padStart(3)}%  ${((Date.now() - t0) / 1000).toFixed(1)}s  sangrías ${sangrias(datos.t)}\n${datos.t}`);
    }
    await sw.evaluate(() => chrome.storage.local.set({ codigo: false }));

    // Fotos para la documentación (al final: la foto de Playwright altera las capturas siguientes).
    if (FOTOS) {
      const caja = await pagina.locator('#video').boundingBox();
      await activar(sw);
      await sleep(400);
      await pagina.mouse.move(caja.x + 60, caja.y + caja.height * 0.8);
      await pagina.mouse.down();
      await pagina.mouse.move(caja.x + caja.width - 60, caja.y + caja.height * 0.95, { steps: 6 });
      await pagina.screenshot({ path: path.join(FOTOS, 'seleccion.png') });
      await pagina.mouse.up();
      await srv.informe();
      await sleep(150);
      await pagina.screenshot({ path: path.join(FOTOS, 'copiado.png') });
    }

    // Página protegida del navegador: no abre nada, marca el botón con "!".
    await pagina.goto('chrome://version');
    await activar(sw);
    const marca = await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return chrome.action.getBadgeText({ tabId: tab.id });
    });
    const okP = marca === '!' && ctx.pages().length === 1;
    if (!okP) fallas++;
    console.log(`${okP ? 'OK ' : 'MAL'} página protegida: marca "${marca}", pestañas ${ctx.pages().length}`);
  } finally {
    await ctx.close();
    srv.close();
  }
  console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallas ? 1 : 0);
})();
