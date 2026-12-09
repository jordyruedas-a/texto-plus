// Documento oculto de Chrome: aquí corre el lector, porque el service worker no tiene DOM.
const api = globalThis.browser || globalThis.chrome;

api.runtime.onMessage.addListener((msg, _remitente, responder) => {
  if (msg && msg.tipo === 'preparar-oculto') { OCR.preparar(!!msg.codigo); return; }
  if (!msg || msg.tipo !== 'ocr-oculto') return;
  let ultimo = '';
  OCR.extraer(msg.img, 'auto', (m) => {
    if (m.texto && m.texto !== ultimo) {
      ultimo = m.texto;
      api.runtime.sendMessage({ tipo: 'progreso-oculto', tabId: msg.tabId, texto: m.texto }).catch(() => {});
    }
  }, { codigo: !!msg.codigo }).then(responder, (e) => responder({ error: String(e && e.message || e) }));
  return true;
});
