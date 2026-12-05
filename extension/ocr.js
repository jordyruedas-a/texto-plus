// Motor de lectura: Tesseract.js corriendo dentro de la extensión (WebAssembly).
// La imagen nunca sale del dispositivo; solo se descarga una vez el diccionario de cada idioma
// (1–4 MB desde cdn.jsdelivr.net) y queda guardado en el navegador para usarse sin internet.
const OCR = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const BASE = api.runtime.getURL('lib/');
  const trabajadores = new Map();
  let avisar = () => {};

  const ESTADOS = {
    'loading tesseract core': 'Cargando el lector',
    'initializing tesseract': 'Preparando el lector',
    'loading language traineddata': 'Descargando idioma (solo la primera vez)',
    'loading language traineddata (from cache)': 'Cargando idioma',
    'initializing api': 'Preparando idioma',
    'recognizing text': 'Leyendo texto',
  };

  function opciones(legacyLang) {
    return {
      workerPath: BASE + 'worker.min.js',
      corePath: BASE + 'core',
      workerBlobURL: false,
      // Un solo núcleo (con soporte "legacy") sirve para detectar el alfabeto y para leer.
      legacyCore: true,
      legacyLang,
      logger: (m) => avisar({ texto: ESTADOS[m.status] || null, progreso: m.progress }),
    };
  }

  function trabajador(idioma) {
    if (!trabajadores.has(idioma)) {
      const p = idioma === 'osd'
        ? Tesseract.createWorker('osd', 0, opciones(true))
        : Tesseract.createWorker(idioma, 1, opciones(false));
      p.catch(() => trabajadores.delete(idioma));
      trabajadores.set(idioma, p);
    }
    return trabajadores.get(idioma);
  }

  async function cargar(src) {
    const blob = src instanceof Blob ? src : await (await fetch(src)).blob();
    return createImageBitmap(blob);
  }

  function lienzo(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    return [c, g];
  }

  function escalar(bmp, f) {
    const [c, g] = lienzo(Math.round(bmp.width * f), Math.round(bmp.height * f));
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }

  // La detección necesita bastantes letras; un renglón suelto (un subtítulo) se repite varias veces.
  // El texto de pantalla (16 px) es chico para la detección: se amplía hasta 3 veces.
  // Se prueba a tamaño original y ampliado y se queda la detección más segura.
  async function detectarAlfabeto(bmp) {
    const n = Math.max(1, Math.min(8, Math.ceil(600 / bmp.height)));
    const amplia = bmp.height < 200 ? Math.min(3, 3000 / bmp.width) : 1;
    const w = await trabajador('osd');
    let mejor = { script: null, conf: -1 };
    for (const a of amplia > 1.2 ? [1, amplia] : [1]) {
      const f = Math.min(a, 3000 / (bmp.height * n), 3000 / bmp.width);
      const [c, g] = lienzo(Math.round(bmp.width * f), Math.round(bmp.height * n * f));
      for (let i = 0; i < n; i++) g.drawImage(bmp, 0, i * bmp.height * f, bmp.width * f, bmp.height * f);
      try {
        const { data } = await w.detect(c);
        if (data.script && data.script_confidence > mejor.conf) mejor = { script: data.script, conf: data.script_confidence };
      } catch (e) { /* pocas letras */ }
    }
    return mejor.script;
  }

  const CJK = '\\u2e80-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef\\u3000-\\u303f';
  const ESPACIOS_CJK = new RegExp(`(?<=[${CJK}])[ \\t]+(?=[${CJK}])`, 'g');

  function limpiar(texto) {
    return texto.replace(ESPACIOS_CJK, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function altoRenglon(data) {
    const altos = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
      if (l.words.length) altos.push(l.bbox.y1 - l.bbox.y0);
    }
    if (!altos.length) return 0;
    altos.sort((a, b) => a - b);
    return altos[Math.floor(altos.length / 2)];
  }

  async function reconocer(imagen, idioma) {
    const w = await trabajador(idioma);
    // Tesseract no acepta ImageBitmap: se pasa como lienzo.
    if (imagen instanceof ImageBitmap) imagen = escalar(imagen, 1);
    const { data } = await w.recognize(imagen, {}, { text: true, blocks: true });
    return { texto: limpiar(data.text || ''), confianza: Math.round(data.confidence || 0), alto: altoRenglon(data) };
  }

  // Lee a tamaño original; si las letras salieron chicas (texto de pantalla), relee ampliado
  // y se queda con la lectura más confiable.
  async function leer(bmp, idioma) {
    let r = await reconocer(bmp, idioma);
    if (r.alto && r.alto < 28) {
      const f = Math.min(4, Math.max(2, Math.ceil(40 / r.alto)));
      if (bmp.width * f * bmp.height * f < 40e6) {
        const r2 = await reconocer(escalar(bmp, f), idioma);
        if (r2.confianza >= r.confianza) r = r2;
      }
    }
    return r;
  }

  // idioma: código de Tesseract o 'auto'. Devuelve { texto, confianza, idioma, alfabeto }.
  async function extraer(src, idioma, alProgresar) {
    avisar = alProgresar || (() => {});
    const bmp = await cargar(src);
    if (idioma !== 'auto') return { ...(await leer(bmp, idioma)), idioma };

    avisar({ texto: 'Detectando idioma', progreso: 0 });
    let alfabeto = null;
    try { alfabeto = await detectarAlfabeto(bmp); } catch (e) { /* pocas letras: se asume latino */ }
    let elegido = POR_ALFABETO[alfabeto] || 'spa+eng';
    let r = await leer(bmp, elegido);
    if (elegido !== 'spa+eng' && r.confianza < 50) {
      // Detección dudosa: comparar con una lectura latina.
      const r2 = await leer(bmp, 'spa+eng');
      if (r2.confianza > r.confianza + 10) { r = r2; elegido = 'spa+eng'; }
    }
    if (elegido === 'spa+eng') {
      const latino = idiomaLatino(r.texto);
      if (latino && latino !== 'spa' && latino !== 'eng') {
        const r2 = await leer(bmp, latino);
        if (r2.confianza >= r.confianza - 5) { r = r2; elegido = latino; }
      } else if (latino) {
        elegido = latino;
      }
    }
    return { ...r, idioma: elegido, alfabeto };
  }

  return { extraer };
})();
