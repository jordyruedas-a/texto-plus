const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { CHROMIUM } = require('../comun');
(async () => {
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage(); await p.setContent('<body></body>');
  await p.addScriptTag({ path: path.resolve(__dirname, '../../extension/imagen.js') });
  const url = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 5000; c.height = 3000; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 5000, 3000); g.fillStyle = '#111'; g.font = '60px Segoe UI';
    for (let y = 90, i = 0; y < 3000 - 60; y += 90, i++) g.fillText(`${i + 1}. El lector debe aguantar pantallas completas con mucho texto sin trabarse ni gastar memoria de más.`, 20, y);
    const bmp = await createImageBitmap(c); const v = IMAGEN.preparar(bmp, false).variantes[0][1]();
    const s = document.createElement('canvas'); s.width = v.width / 4; s.height = v.height / 4; s.getContext('2d').drawImage(v, 0, 0, s.width, s.height); return s.toDataURL();
  });
  fs.writeFileSync(path.join(__dirname, 'ver-enorme.png'), Buffer.from(url.split(',')[1], 'base64'));
  await nav.close();
})();
