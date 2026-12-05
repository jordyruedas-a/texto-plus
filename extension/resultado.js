// Página de resultado: muestra la imagen, la lee y deja copiar o guardar el texto.
const api = globalThis.browser || globalThis.chrome;
const $ = (id) => document.getElementById(id);

const ui = {
  zona: $('zona'), vista: $('vista'), vacio: $('vacio'), origen: $('origen'), aviso: $('aviso'),
  idioma: $('idioma'), unir: $('unir'), copiar: $('copiar'), copiarTxt: $('copiar-txt'), bajar: $('bajar'),
  estado: $('estado'), estadoTxt: $('estado-txt'), estadoPct: $('estado-pct'), barra: $('barra'),
  detalle: $('detalle'), chipIdioma: $('chip-idioma'), chipConf: $('chip-conf'), salida: $('salida'), archivo: $('archivo'),
};

let imagen = null;   // dataURL o Blob de la imagen actual
let original = '';   // texto tal como salió del lector
let trabajo = 0;     // para ignorar lecturas viejas si se cambia de imagen o idioma

// ---- Idiomas ----
function llenarIdiomas(actual) {
  const auto = new Option('Automático', 'auto');
  ui.idioma.append(auto);
  const grupo = document.createElement('optgroup');
  grupo.label = 'Elegir idioma';
  [...IDIOMAS].sort((a, b) => a[1].localeCompare(b[1], 'es'))
    .forEach(([codigo, nombre]) => grupo.append(new Option(nombre, codigo)));
  ui.idioma.append(grupo);
  ui.idioma.value = actual;
  if (ui.idioma.value !== actual) ui.idioma.value = 'auto';
}

// ---- Estado ----
function progreso({ texto, progreso: p }) {
  ui.estado.hidden = false;
  if (texto) ui.estadoTxt.textContent = texto + '…';
  const conocido = typeof p === 'number' && p > 0 && p < 1;
  ui.barra.parentElement.classList.toggle('indefinida', !conocido);
  ui.barra.style.width = conocido ? Math.round(p * 100) + '%' : '0';
  ui.estadoPct.textContent = conocido ? Math.round(p * 100) + '%' : '';
}

function mostrarTexto() {
  ui.salida.value = ui.unir.getAttribute('aria-pressed') === 'true' ? unirRenglones(original) : original;
  const hay = ui.salida.value.trim().length > 0;
  ui.copiar.disabled = ui.bajar.disabled = !hay;
}

function unirRenglones(t) {
  return t.split(/\n{2,}/).map((p) => p
    .replace(/(\p{Ll})-\n(?=\p{Ll})/gu, '$1')
    .replace(/(?<=[⺀-鿿＀-￯])\n(?=[⺀-鿿＀-￯])/g, '')
    .replace(/\s*\n\s*/g, ' ')).join('\n\n');
}

// ---- Lectura ----
async function procesar() {
  if (!imagen) return;
  const id = ++trabajo;
  ui.detalle.hidden = true;
  ui.copiar.disabled = ui.bajar.disabled = true;
  ui.salida.value = '';
  ui.salida.placeholder = 'Leyendo…';
  progreso({ texto: 'Preparando', progreso: 0 });
  try {
    const r = await OCR.extraer(imagen, ui.idioma.value, (m) => { if (id === trabajo) progreso(m); });
    if (id !== trabajo) return;
    original = r.texto;
    mostrarTexto();
    ui.salida.placeholder = 'No se encontró texto. Prueba con un área más grande o elige el idioma a mano.';
    ui.chipIdioma.textContent = (ui.idioma.value === 'auto' ? 'Detectado: ' : '') + nombreIdioma(r.idioma);
    ui.chipConf.textContent = r.texto ? `Confianza ${r.confianza}%` : 'Sin texto';
    ui.chipConf.className = 'chip ' + (r.texto && r.confianza < 60 ? 'baja' : 'tenue');
    ui.detalle.hidden = false;
    document.body.dataset.listo = '1';
  } catch (e) {
    if (id !== trabajo) return;
    console.error(e);
    ui.salida.placeholder = 'No se pudo leer: ' + (e && e.message ? e.message : e) +
      '\nSi es la primera vez con este idioma, revisa tu conexión (se descarga su diccionario).';
    document.body.dataset.listo = 'error';
  } finally {
    if (id === trabajo) ui.estado.hidden = true;
  }
}

function mostrarImagen(src, info) {
  imagen = src;
  ui.vista.src = typeof src === 'string' ? src : URL.createObjectURL(src);
  ui.vista.hidden = false;
  ui.vacio.hidden = true;
  ui.origen.hidden = !info;
  if (info) ui.origen.textContent = info;
  procesar();
}

// ---- Entradas: captura pendiente, archivo, pegar, arrastrar ----
async function tomarPendiente() {
  const { pendiente } = await api.storage.local.get('pendiente');
  if (!pendiente) return false;
  await api.storage.local.remove('pendiente');
  mostrarImagen(pendiente.img, pendiente.titulo || pendiente.url || '');
  return true;
}

ui.archivo.addEventListener('change', () => {
  const f = ui.archivo.files[0];
  if (f) mostrarImagen(f, f.name);
  ui.archivo.value = '';
});

document.addEventListener('paste', (e) => {
  const item = [...(e.clipboardData ? e.clipboardData.items : [])].find((i) => i.type.startsWith('image/'));
  if (!item) return;
  e.preventDefault();
  ui.aviso.hidden = true;
  mostrarImagen(item.getAsFile(), 'Imagen pegada');
});

['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => {
  e.preventDefault();
  ui.zona.classList.add('encima');
}));
['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (e) => {
  e.preventDefault();
  if (t === 'dragleave' && e.relatedTarget) return;
  ui.zona.classList.remove('encima');
}));
document.addEventListener('drop', (e) => {
  const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
  if (f) mostrarImagen(f, f.name);
});

// ---- Botones ----
ui.idioma.addEventListener('change', () => {
  api.storage.local.set({ idioma: ui.idioma.value });
  procesar();
});

ui.unir.addEventListener('click', () => {
  ui.unir.setAttribute('aria-pressed', String(ui.unir.getAttribute('aria-pressed') !== 'true'));
  api.storage.local.set({ unir: ui.unir.getAttribute('aria-pressed') === 'true' });
  mostrarTexto();
});

ui.copiar.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(ui.salida.value);
  } catch (e) {
    ui.salida.select();
    document.execCommand('copy');
  }
  ui.copiar.classList.add('listo');
  ui.copiarTxt.textContent = '¡Copiado!';
  setTimeout(() => { ui.copiar.classList.remove('listo'); ui.copiarTxt.textContent = 'Copiar'; }, 1600);
});

ui.bajar.addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ui.salida.value], { type: 'text/plain;charset=utf-8' }));
  const fecha = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  a.download = `texto-${fecha}.txt`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// ---- Inicio ----
(async () => {
  const pref = await api.storage.local.get(['idioma', 'unir']);
  llenarIdiomas(pref.idioma || 'auto');
  ui.unir.setAttribute('aria-pressed', String(!!pref.unir));
  if (new URLSearchParams(location.search).get('aviso') === 'protegida') {
    ui.aviso.textContent = 'Esa pestaña es una página del navegador y no se puede fotografiar. ' +
      'Toma una captura de pantalla y pégala aquí, o ábrela con «Abrir imagen».';
    ui.aviso.hidden = false;
  }
  if (!(await tomarPendiente())) document.body.dataset.listo = 'vacio';
})();
