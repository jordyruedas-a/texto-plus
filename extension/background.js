// Texto+ (fondo): al tocar el botón toma una foto de la pestaña (así un video queda congelado),
// abre encima el selector de área y lee el recorte. Todo pasa en la misma página: el texto
// se copia solo y aparece un aviso. Sin popup ni pestañas nuevas.
//
// Dónde corre el lector (Tesseract.js):
// - Firefox y Firefox Android: aquí mismo (el fondo es una página con DOM; ver "scripts" en manifest.json).
// - Chrome: en un documento oculto (offscreen.html), porque el service worker no puede crear lienzos ni workers.
const api = globalThis.browser || globalThis.chrome;
const EN_FONDO = typeof OCR !== 'undefined';

function avisoBoton(tabId, titulo) {
  api.action.setBadgeBackgroundColor?.({ tabId, color: '#ef4444' });
  api.action.setBadgeText({ tabId, text: '!' });
  api.action.setTitle({ tabId, title: titulo });
  setTimeout(() => {
    api.action.setBadgeText({ tabId, text: '' });
    api.action.setTitle({ tabId, title: 'Texto+: extraer texto' });
  }, 4000);
}

async function iniciar(tab) {
  if (!tab || tab.id == null) return;
  let img;
  try {
    img = await api.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['seleccion.js'] });
    await api.tabs.sendMessage(tab.id, { tipo: 'seleccionar', img });
    prepararLector();
  } catch (e) {
    // Páginas del navegador (ajustes, tienda, pestaña nueva): no dejan fotografiar ni dibujar encima.
    avisoBoton(tab.id, 'Texto+ no puede usarse en esta página del navegador');
  }
}

let documentoOculto = null;
function prepararDocumentoOculto() {
  documentoOculto ??= api.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['WORKERS'],
    justification: 'Leer el texto de la imagen con Tesseract.js (WebAssembly) dentro de la extensión',
  }).catch((e) => {
    if (!/single offscreen/i.test(String(e && e.message))) { documentoOculto = null; throw e; }
  });
  return documentoOculto;
}

// Carga el lector mientras la persona recorta, para que al soltar ya esté listo.
function prepararLector() {
  if (EN_FONDO) return OCR.preparar();
  prepararDocumentoOculto()
    .then(() => api.runtime.sendMessage({ tipo: 'preparar-oculto' }))
    .catch(() => {});
}

// Lee la imagen y avisa del progreso a la pestaña. Devuelve { texto, confianza, idioma }.
async function leerTexto(img, tabId) {
  const progreso = (texto) => api.tabs.sendMessage(tabId, { tipo: 'progreso', texto }).catch(() => {});
  if (EN_FONDO) {
    let ultimo = '';
    return OCR.extraer(img, 'auto', (m) => {
      if (m.texto && m.texto !== ultimo) progreso(ultimo = m.texto);
    });
  }
  await prepararDocumentoOculto();
  const r = await api.runtime.sendMessage({ tipo: 'ocr-oculto', img, tabId });
  if (!r || r.error) throw new Error(r ? r.error : 'sin respuesta del lector');
  return r;
}

api.action.onClicked.addListener(iniciar);

api.runtime.onMessage.addListener((msg, sender, responder) => {
  if (!msg) return;
  if (msg.tipo === 'leer' && sender.tab) {
    leerTexto(msg.img, sender.tab.id)
      .then((r) => responder({ ok: true, texto: r.texto, idioma: r.idioma, confianza: r.confianza }))
      .catch((e) => responder({ ok: false, error: String(e && e.message || e) }));
    return true; // respuesta asíncrona
  }
  if (msg.tipo === 'progreso-oculto') {
    api.tabs.sendMessage(msg.tabId, { tipo: 'progreso', texto: msg.texto }).catch(() => {});
  }
});

// Menú del clic derecho (no existe en Firefox Android).
if (api.contextMenus) {
  api.runtime.onInstalled.addListener(async () => {
    await api.contextMenus.removeAll();
    api.contextMenus.create({ id: 'texto-plus', title: 'Extraer texto de la pantalla', contexts: ['all'] });
  });
  api.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'texto-plus') iniciar(tab);
  });
}
