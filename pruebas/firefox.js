// Prueba de punta a punta en Firefox real (Selenium + geckodriver).
// Instala una copia de la extensión como complemento temporal, abre pruebas/demo, dispara Texto+,
// arrastra sobre cada zona, compara el texto leído y lo pega para comprobar el portapapeles.
// Uso: node pruebas/firefox.js [carpeta para fotos]   Variable FIREFOX=<ruta a firefox.exe> opcional.
const path = require('path');
const fs = require('fs');
const { Builder, Origin, Key } = require('selenium-webdriver');
const firefox = require('selenium-webdriver/firefox');
const { CASOS, parecido, servidor, copiaDePrueba } = require('./comun');

const FOTOS = process.argv[2];
const FIREFOX = process.env.FIREFOX || 'C:/Program Files/Mozilla Firefox/firefox.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperar(d, fn, ms = 180000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const v = await d.executeScript(fn);
    if (v) return v;
    await sleep(300);
  }
  throw new Error('tiempo agotado');
}

(async () => {
  const srv = await servidor(path.resolve(__dirname, 'demo'));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const ext = copiaDePrueba(base + 'informe');
  const opt = new firefox.Options().setBinary(FIREFOX).addArguments('-headless').windowSize({ width: 1280, height: 900 });
  opt.setPreference('media.autoplay.default', 0);
  const d = await new Builder().forBrowser('firefox').setFirefoxOptions(opt).build();
  let fallas = 0;
  try {
    await d.installAddon(ext, true);
    await d.get(base);
    await esperar(d, 'return document.getElementById("video").currentTime > 0.5');

    for (const caso of CASOS) {
      const c = await d.executeScript(`const r = document.getElementById(arguments[0]).getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };`, caso.id);
      const r = caso.recorte
        ? { x: c.x + 4, y: c.y + c.h * caso.recorte.y, w: c.w - 8, h: c.h * caso.recorte.h }
        : { x: c.x - 6, y: c.y - 6, w: c.w + 12, h: c.h + 12 };
      const t0 = Date.now();
      await d.executeScript('window.postMessage("texto-plus-prueba", "*")');
      await sleep(1200);
      const P = (x, y) => ({ x: Math.round(x), y: Math.round(y), origin: Origin.VIEWPORT });
      await d.actions()
        .move(P(r.x, r.y)).press()
        .move({ ...P(r.x + r.w * 0.6, r.y + r.h * 0.7), duration: 150 })
        .move({ ...P(r.x + r.w, r.y + r.h), duration: 150 })
        .release().perform();
      const datos = await srv.informe();
      await sleep(400);
      // Pegar en un cuadro de texto de la página para ver qué quedó en el portapapeles.
      await d.executeScript(`let t = document.getElementById('pegar'); if (!t) { t = document.createElement('textarea');
        t.id = 'pegar'; t.style.cssText = 'position:fixed;left:0;bottom:0;width:200px;height:40px'; document.body.append(t); }
        t.value = ''; t.focus();`);
      await d.actions().keyDown(Key.CONTROL).sendKeys('v').keyUp(Key.CONTROL).perform();
      const copiado = (await d.executeScript('return document.getElementById("pegar").value')).replace(/\r\n/g, '\n');
      const p = Math.max(...caso.esperado.map((e) => parecido(datos.t, e)));
      const ok = p >= 0.85 && copiado === datos.t;
      if (!ok) fallas++;
      console.log(`${ok ? 'OK ' : 'MAL'} ${caso.id.padEnd(6)} ${(p * 100).toFixed(0).padStart(3)}%  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${datos.idioma} · ${datos.conf}%  portapapeles: ${copiado === datos.t ? 'sí' : 'NO'}\n      ${datos.t.replace(/\n/g, ' ⏎ ')}`);
    }
    const ventanas = (await d.getAllWindowHandles()).length;
    if (ventanas !== 1) fallas++;
    console.log(`${ventanas === 1 ? 'OK ' : 'MAL'} pestañas abiertas: ${ventanas}`);
  } finally {
    await d.quit();
    srv.close();
  }
  console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallas ? 1 : 0);
})();
