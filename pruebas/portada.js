// Genera docs/portada.png (imagen de cabecera del README) con las capturas de docs/.
// Uso: node pruebas/portada.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { CHROMIUM } = require('./comun');

const d = (f) => 'data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '../docs', f)).toString('base64');
const logo = 'data:image/svg+xml;base64,' + fs.readFileSync(path.resolve(__dirname, '../extension/icons/logo.svg')).toString('base64');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; width: 1600px; height: 760px; overflow: hidden; font-family: "Segoe UI", system-ui, sans-serif; color: #e2e8f0;
    background: radial-gradient(900px 500px at 90% -10%, rgba(139,92,246,.35), transparent 60%),
      radial-gradient(800px 500px at -10% 110%, rgba(34,211,238,.25), transparent 60%), #0b0d17; }
  .izq { position: absolute; left: 80px; top: 130px; width: 560px; }
  .marca { display: flex; align-items: center; gap: 20px; font-size: 64px; font-weight: 800; letter-spacing: -.02em; }
  .marca img { width: 88px; height: 88px; }
  .marca b { background: linear-gradient(135deg,#22d3ee,#8b5cf6); -webkit-background-clip: text; color: transparent; }
  h2 { font-size: 34px; line-height: 1.25; font-weight: 600; margin: 34px 0 22px; }
  p { font-size: 22px; color: #94a3b8; line-height: 1.5; margin: 0 0 26px; }
  .chips span { display: inline-block; margin: 0 8px 10px 0; padding: 8px 16px; border-radius: 99px; font-size: 18px; font-weight: 600;
    background: rgba(34,211,238,.14); color: #67e8f9; }
  .pc { position: absolute; left: 700px; top: 70px; width: 780px; border-radius: 14px; box-shadow: 0 30px 80px rgba(0,0,0,.6);
    border: 1px solid rgba(148,163,184,.2); }
  .pc2 { top: 360px; left: 760px; width: 560px; }
  .movil { position: absolute; left: 1370px; top: 150px; width: 200px; border-radius: 24px; border: 6px solid #1e2235;
    box-shadow: 0 30px 80px rgba(0,0,0,.6); }
</style></head><body>
  <div class="izq">
    <div class="marca"><img src="${logo}"><span>Texto<b>+</b></span></div>
    <h2>Copia el texto de lo que ves: videos, imágenes y páginas.</h2>
    <p>Arrastra sobre la pantalla y listo. Detecta el idioma solo y todo se lee en tu dispositivo.</p>
    <div class="chips"><span>Chrome</span><span>Firefox</span><span>Firefox Android</span><span>45 idiomas</span></div>
  </div>
  <img class="pc" src="${d('seleccion.png')}">
  <img class="pc pc2" src="${d('resultado-japones.png')}">
  <img class="movil" src="${d('android-resultado.png')}">
</body></html>`;

(async () => {
  const nav = await chromium.launch({ executablePath: CHROMIUM });
  const p = await nav.newPage({ viewport: { width: 1600, height: 760 } });
  await p.setContent(html);
  await p.screenshot({ path: path.resolve(__dirname, '../docs/portada.png') });
  await nav.close();
})();
