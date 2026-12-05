// Texto+ (fondo): toma una foto de la pestaña en el momento del clic, para que el cuadro de un
// video quede congelado, y abre encima el selector de área. Sin popup, así funciona igual en
// Chrome, Firefox y Firefox Android (donde los popups se abren como pestaña aparte).
const api = globalThis.browser || globalThis.chrome;

function abrirResultado(tab, extra = '') {
  const datos = { url: api.runtime.getURL('resultado.html' + extra) };
  if (tab && typeof tab.index === 'number') datos.index = tab.index + 1;
  return api.tabs.create(datos);
}

async function iniciar(tab) {
  if (!tab || tab.id == null) return abrirResultado(null);
  let img;
  try {
    img = await api.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  } catch (e) {
    // Páginas del navegador (ajustes, tienda, pestaña nueva): no se pueden fotografiar.
    return abrirResultado(tab, '?aviso=protegida');
  }
  try {
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['seleccion.js'] });
    await api.tabs.sendMessage(tab.id, { tipo: 'seleccionar', img });
  } catch (e) {
    // Se pudo fotografiar pero no dibujar encima (p. ej. visor de PDF): usar la pantalla entera.
    await api.storage.local.set({ pendiente: { img, titulo: tab.title || '', url: tab.url || '' } });
    abrirResultado(tab);
  }
}

api.action.onClicked.addListener(iniciar);

api.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.tipo === 'abrir-resultado') abrirResultado(sender.tab);
});

// Menú del clic derecho (no existe en Firefox Android).
if (api.contextMenus) {
  api.runtime.onInstalled.addListener(async () => {
    await api.contextMenus.removeAll();
    api.contextMenus.create({ id: 'texto-plus', title: 'Extraer texto de la pantalla', contexts: ['all'] });
    api.contextMenus.create({ id: 'texto-plus-abrir', title: 'Extraer texto de una imagen o captura…', contexts: ['action'] });
  });
  api.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'texto-plus') iniciar(tab);
    if (info.menuItemId === 'texto-plus-abrir') abrirResultado(tab);
  });
}
