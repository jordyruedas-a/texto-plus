// Ruta de Chromium para las pruebas: variable CHROMIUM o el Chromium de Playwright instalado.
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');

function buscarChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of dirs) {
    const exe = path.join(base, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return undefined; // que Playwright use el suyo
}

const CASOS = [
  { id: 'video', esperado: ['Bonjour à tous, bienvenue dans ce cours.', 'Aujourd’hui nous allons apprendre à lire.'], recorte: { y: 0.8, h: 0.15 } },
  { id: 'es', esperado: ['El aprendizaje es un tesoro que acompañará a su dueño a todas partes. La educación no cambia el mundo: cambia a las personas que van a cambiar el mundo.'] },
  { id: 'cartel', esperado: ['Willkommen im Café Frühstück bis 11 Uhr · Größere Portionen Heute: Apfelstrudel mit Sahne für 4,50 €'] },
  { id: 'ja', esperado: ['知識は力なり。毎日少しずつ学ぶことが大切です。'] },
  { id: 'ru', esperado: ['Ученье — свет, а неученье — тьма.'] },
  { id: 'verso', esperado: ['Y yo sigo aquí, esperándote'] },
  { id: 'letra', esperado: ['Camino por la orilla del mar buscando la luz que dejaste al pasar y el viento me canta tu nombre otra vez'] },
  { id: 'ar', esperado: ['اطلبوا العلم من المهد إلى اللحد'] },
];

// Parecido entre 0 y 1 (distancia de edición sobre texto sin espacios ni puntuación).
function parecido(a, b) {
  const n = (s) => s.toLowerCase().normalize('NFC').replace(/[\s\p{P}\p{S}]/gu, '');
  a = n(a); b = n(b);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return 1 - d[a.length][b.length] / Math.max(a.length, b.length, 1);
}

// Sirve pruebas/demo y recibe en POST /informe lo que leyó la extensión (copia de prueba).
// host: '127.0.0.1' o '0.0.0.0' (Android). puerto: 0 = cualquiera libre.
function servidor(dir, host = '127.0.0.1', puerto = 0) {
  dir = path.resolve(dir);
  const tipos = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.webm': 'video/webm', '.png': 'image/png' };
  const cola = [], esperando = [];
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      if (req.method === 'OPTIONS' || (req.method === 'POST' && req.url === '/informe')) {
        let cuerpo = '';
        req.on('data', (x) => { cuerpo += x; });
        req.on('end', () => {
          res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
          res.end();
          if (req.method !== 'POST') return;
          const dato = JSON.parse(cuerpo);
          if (esperando.length) esperando.shift()(dato); else cola.push(dato);
        });
        return;
      }
      const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
      if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(puerto, host, () => ok(s));
    s.informe = (ms = 180000) => cola.length ? Promise.resolve(cola.shift()) : new Promise((bien, mal) => {
      const t = setTimeout(() => mal(new Error('sin informe del resultado')), ms);
      esperando.push((d) => { clearTimeout(t); bien(d); });
    });
  });
}

// Copia de la extensión con permiso para todas las páginas: en una prueba automática no hay
// clic real que otorgue "activeTab".
function copiaDePrueba(informe) {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'textoplus-'));
  fs.cpSync(path.resolve(__dirname, '../extension'), dest, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dest, 'manifest.json'), 'utf8'));
  m.host_permissions = ['<all_urls>'];
  // Gancho de prueba: la página manda postMessage('texto-plus-prueba') y el fondo llama a iniciar().
  m.content_scripts = [{ matches: ['http://*/*'], js: ['prueba.js'] }];
  fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(m, null, 2));
  fs.writeFileSync(path.join(dest, 'prueba.js'), "window.addEventListener('message', (e) => { if (e.data === 'texto-plus-prueba') (globalThis.browser || chrome).runtime.sendMessage({ tipo: 'prueba-iniciar' }); });");
  fs.appendFileSync(path.join(dest, 'background.js'),
    "\napi.runtime.onMessage.addListener((m, s) => { if (m && m.tipo === 'prueba-iniciar') iniciar(s.tab); });\n");
  if (informe) {
    // El fondo avisa al servidor de prueba qué leyó.
    fs.appendFileSync(path.join(dest, 'background.js'), `
const leerOriginal = leerTexto;
leerTexto = async (...args) => {
  const r = await leerOriginal(...args);
  fetch(${JSON.stringify(informe)}, { method: 'POST', body: JSON.stringify({ t: r.texto, idioma: r.idioma, conf: r.confianza }) });
  return r;
};
`);
  }
  return dest;
}


// Modo Código (pruebas/demo/codigo.html): Python con sangría de 4 y JavaScript oscuro con sangría de 2.
const CASOS_CODIGO = [
  { id: 'py', esperado: 'def promedio(numeros):\n    if not numeros:\n        return 0\n    total = 0\n    for n in numeros:\n        if n > 0:\n            total += n\n    return total / len(numeros)' },
  { id: 'js', esperado: 'function saludar(nombre) {\n  const hora = new Date().getHours();\n  if (hora < 12) {\n    return "Buenos días, " + nombre;\n  }\n\n  // por la tarde\n  return "Buenas tardes, " + nombre;\n}' },
];

module.exports = { CHROMIUM: buscarChromium(), CASOS, CASOS_CODIGO, parecido, servidor, copiaDePrueba };

