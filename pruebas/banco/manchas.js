// Lista las manchas de la variante global de una imagen: node manchas.js img.png
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
(async () => {
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage(); await p.setContent('<body></body>');
  await p.addScriptTag({ path: path.resolve(__dirname, '../../extension/imagen.js') });
  console.log(await p.evaluate(async (src) => {
    const bmp = await createImageBitmap(await (await fetch(src)).blob());
    const I = IMAGEN._interno; const px = I.recortarOrillas(I.leerPixeles(bmp));
    const hist = new Uint32Array(256); for (const v of px.lum) hist[v]++; let moda = 0; for (let v = 1; v < 256; v++) if (hist[v] > hist[moda]) moda = v;
    const m = px.lum.map((v) => (Math.abs(v - moda) > 40 ? 1 : 0));
    return JSON.stringify({ w: px.w, h: px.h, moda, l: I.manchas(m, px.w, px.h).lista.map((x) => [x.x0, x.y0, x.w, x.h, x.area]) });
  }, 'data:image/png;base64,' + fs.readFileSync(process.argv[2]).toString('base64')));
  await nav.close();
})();
