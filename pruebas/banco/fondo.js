// Depura el fondo local y la máscara: node pruebas/banco/fondo.js archivo.png
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
(async () => {
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage();
  await p.setContent('<body></body>');
  await p.addScriptTag({ path: path.resolve(__dirname, '../../extension/imagen.js') });
  const src = 'data:image/png;base64,' + fs.readFileSync(process.argv[2]).toString('base64');
  const r = await p.evaluate(async (src) => {
    const bmp = await createImageBitmap(await (await fetch(src)).blob());
    const { leerPixeles, manchas, fondoLocal } = IMAGEN._interno;
    const px = leerPixeles(bmp); const { w, h, lum } = px;
    const radio = Number(new URLSearchParams(location.search).get('r')) || 40;
    const f = fondoLocal(lum, w, h, radio);
    const c = document.createElement('canvas'); c.width = w; c.height = h * 2;
    const g = c.getContext('2d'); const im = g.createImageData(w, h * 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x, b = f(x, y), k = Math.abs(lum[j] - b) > 32 ? 0 : 255;
      im.data.set([b, b, b, 255], j * 4); im.data.set([k, k, k, 255], (j + w * h) * 4);
    }
    g.putImageData(im, 0, 0); return c.toDataURL();
  }, src);
  fs.writeFileSync(process.argv[2].replace('.png', '-fondo.png'), Buffer.from(r.split(',')[1], 'base64'));
  await nav.close();
})();
