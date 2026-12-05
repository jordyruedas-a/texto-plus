// Genera los PNG de icons/ a partir de icons/logo.svg.  Uso: node pruebas/iconos.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { CHROMIUM } = require('./comun');

(async () => {
  const svg = fs.readFileSync(path.resolve(__dirname, '../extension/icons/logo.svg'), 'utf8');
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage();
  for (const t of [16, 32, 48, 96, 128, 256]) {
    await p.setViewportSize({ width: t, height: t });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${t}px;height:${t}px;display:block}</style>${svg}`);
    const destino = t === 256 ? path.resolve(__dirname, '../docs/logo-256.png') : path.resolve(__dirname, `../extension/icons/icon-${t}.png`);
    await p.screenshot({ path: destino, omitBackground: true });
  }
  await nav.close();
})();
