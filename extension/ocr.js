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

  // 'codigo': inglés sin diccionarios de palabras. El diccionario "corrige" los símbolos del código
  // hacia palabras (0 → ©, } → J); sin él cada carácter se lee tal cual. Solo inglés porque lee
  // mejor los números y es más rápido (a cambio, no pone acentos en comentarios en español).
  function trabajador(idioma) {
    if (!trabajadores.has(idioma)) {
      const p = idioma === 'osd'
        ? Tesseract.createWorker('osd', 0, opciones(true))
        : idioma === 'codigo'
          ? Tesseract.createWorker('eng', 1, opciones(false), { load_system_dawg: '0', load_freq_dawg: '0' })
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

  const mediana = (v) => {
    if (!v.length) return 0;
    const s = [...v].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  // Mide la imagen antes de leerla: color del fondo y alto típico de las letras
  // (renglones de píxeles con tinta). Así se elige el tamaño de lectura en una sola pasada.
  function medir(bmp) {
    const k = Math.min(1, 1600 / bmp.width); // basta una muestra de 1600 px de ancho
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const lum = new Uint8Array(w * h);
    const hist = new Uint32Array(64);
    for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
      const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      lum[j] = l;
      hist[l >> 2]++;
    }
    let fondo = 0;
    for (let b = 1; b < 64; b++) if (hist[b] > hist[fondo]) fondo = b;
    fondo = fondo * 4 + 2;
    const tinta = new Uint16Array(h);
    for (let y = 0; y < h; y++) {
      let n = 0;
      for (let x = y * w, f = x + w; x < f; x++) if (Math.abs(lum[x] - fondo) > 70) n++;
      tinta[y] = n;
    }
    const minimo = Math.max(1, Math.round(w * 0.002));
    const altos = [];
    let inicio = -1;
    for (let y = 0; y <= h; y++) {
      const hay = y < h && tinta[y] >= minimo;
      if (hay && inicio < 0) inicio = y;
      if (!hay && inicio >= 0) { if (y - inicio >= 3) altos.push((y - inicio) / k); inicio = -1; }
    }
    return { oscuro: fondo < 110, alto: mediana(altos) };
  }

  // Prepara la imagen para el lector: tamaño ideal (letras de ~40 px de alto), gris y,
  // si el fondo es oscuro (temas oscuros, subtítulos), colores invertidos: texto oscuro sobre claro.
  function preparar(bmp, m, codigo) {
    let f = 1;
    if (m.alto) {
      // El código tiene símbolos finos (0 con barra, comas, puntos): se lee más grande.
      f = Math.min(5, Math.max(0.5, (codigo ? 56 : 40) / m.alto));
      // Texto normal: solo se cambia el tamaño si las letras son muy chicas o muy grandes.
      if ((f > 0.75 && f < 1.3) || (!codigo && m.alto >= 22 && m.alto <= 90)) f = 1;
    }
    f = Math.min(f, Math.sqrt(30e6 / (bmp.width * bmp.height)));
    const [c, g] = lienzo(Math.max(1, Math.round(bmp.width * f)), Math.max(1, Math.round(bmp.height * f)));
    g.imageSmoothingQuality = 'high';
    g.filter = m.oscuro ? 'grayscale(1) invert(1)' : 'grayscale(1)';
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

  // ---- Código: reconstruye la sangría y los espacios a partir de la posición de cada palabra ----

  // Comillas y guiones tipográficos que el lector confunde con los del teclado.
  function teclado(t) {
    return t.replace(/[‘’‚′`]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[«»]/g, (x) => (x === '«' ? '<<' : '>>'));
  }

  // Confusiones típicas de las fuentes de código: el cero con barra o punto sale como ©, Ø o θ,
  // y una llave de cierre sola en su renglón sale como J.
  // Una O suelta donde va un número (después de =, return, operadores o junto a dígitos) es un cero.
  function simbolos(t) {
    return t
      .replace(/[©®ØøθΘ⊘∅]/g, '0')
      .replace(/^(\s*)[J]\s*$/, '$1}')
      .replace(/(?<=[=<>+\-*/%(,[:]\s*|\breturn\s+|\d)O(?=[\s;,)\]:.]|\d|$)/g, '0')
      .replace(/(?<=\d)O|O(?=\d)/g, '0');
  }

  function armarCodigo(data) {
    const lineas = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
      const ws = l.words.filter((w) => w.text.trim());
      if (ws.length) lineas.push({ y0: l.bbox.y0, y1: l.bbox.y1, ws });
    }
    if (!lineas.length) return '';
    lineas.sort((a, b) => a.y0 - b.y0);

    // Paso entre letras (el código casi siempre usa fuente de ancho fijo). La tinta de una palabra de
    // n letras mide (n - 1) pasos más el ancho de una letra (~0.6 paso).
    const anchos = [];
    for (const l of lineas) for (const w of l.ws) {
      const n = [...w.text].length;
      if (n >= 3) anchos.push((w.bbox.x1 - w.bbox.x0) / (n - 0.4));
    }
    const ca = mediana(anchos) || mediana(lineas.map((l) => l.y1 - l.y0)) * 0.55 || 8;

    // Sangría de cada renglón en columnas, ajustada a la unidad del archivo (2 o 4 espacios).
    const margen = Math.min(...lineas.map((l) => l.ws[0].bbox.x0));
    const cols = lineas.map((l) => Math.max(0, Math.round((l.ws[0].bbox.x0 - margen) / ca)));
    const error = (u) => cols.reduce((s, c) => s + Math.abs(c - Math.round(c / u) * u), 0);
    const positivas = cols.filter((c) => c > 0);
    let unidad = 1;
    if (positivas.length) unidad = error(2) < error(4) - 0.5 || Math.min(...positivas) <= 2 ? 2 : 4;
    const sangria = cols.map((c) => (c ? Math.max(unidad, Math.round(c / unidad) * unidad) : 0));

    // Paso entre renglones para detectar renglones vacíos.
    const pasos = [];
    for (let i = 1; i < lineas.length; i++) pasos.push(lineas[i].y0 - lineas[i - 1].y0);
    const paso = mediana(pasos.filter((p) => p > 0)) || (lineas[0].y1 - lineas[0].y0) * 1.4;

    const salida = [];
    lineas.forEach((l, i) => {
      if (i) {
        const vacios = Math.min(2, Math.round((l.y0 - lineas[i - 1].y0) / paso) - 1);
        for (let k = 0; k < vacios; k++) salida.push('');
      }
      // Entre la tinta de dos palabras hay los espacios reales más ~0.4 paso de márgenes de las letras.
      // Si el lector partió algo sin espacio real ("promedio(" "numeros"), sale 0 y se vuelve a juntar.
      let t = l.ws[0].text;
      for (let j = 1; j < l.ws.length; j++) {
        const hueco = (l.ws[j].bbox.x0 - l.ws[j - 1].bbox.x1) / ca;
        t += ' '.repeat(Math.max(0, Math.round(hueco - 0.4))) + l.ws[j].text;
      }
      salida.push(simbolos(teclado(' '.repeat(sangria[i]) + t)).replace(/\s+$/, ''));
    });
    return salida.join('\n');
  }

  async function reconocer(imagen, idioma, codigo) {
    const w = await trabajador(idioma);
    // Código: un solo bloque de renglones (no columnas), sin juntar espacios.
    if (codigo) {
      await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_blacklist: '©®™¢£¥§¶°±µ¬¦' });
    } else {
      await w.setParameters({ tessedit_pageseg_mode: '3' });
    }
    const { data } = await w.recognize(imagen, {}, { text: true, blocks: !!codigo });
    const texto = codigo ? armarCodigo(data) : limpiar(data.text || '');
    return { texto, confianza: Math.round(data.confidence || 0) };
  }

  // "CBeT", "HeyueHbe": así sale el ruso leído con letras latinas.
  function pareceConfundido(texto) {
    const palabras = texto.match(/\p{L}{3,}/gu) || [];
    if (!palabras.length) return false;
    const raras = palabras.filter((p) => /\p{Ll}\p{Lu}/u.test(p)).length;
    return raras / palabras.length >= 0.3;
  }

  // Confianza a partir de la cual una lectura se da por buena y no se prueba nada más.
  const BUENA = 75;

  // idioma: código de Tesseract o 'auto'. codigo: true para respetar sangría y espacios.
  // Devuelve { texto, confianza, idioma, alfabeto }.
  // En 'auto' lee primero con español e inglés, que es lo más común y lo más rápido: una sola pasada.
  // Solo si esa lectura sale dudosa detecta el alfabeto, y otro alfabeto gana únicamente con
  // una lectura claramente mejor (así un texto latino nunca termina con letras rusas o griegas).
  // Cada lector (WebAssembly + idioma) ocupa decenas de MB. En Firefox el fondo es una página que no se cierra,
  // así que se apagan solos tras un rato sin uso y se vuelven a crear al leer otra vez (el idioma ya está guardado).
  const SIN_USO_MS = 90_000;
  let reloj = null, ocupados = 0;
  function usar() { clearTimeout(reloj); reloj = setTimeout(liberar, SIN_USO_MS); }
  function liberar() {
    if (ocupados) return usar();
    const lista = [...trabajadores.values()];
    trabajadores.clear();
    lista.forEach(p => p.then(w => w.terminate()).catch(() => {}));
  }

  async function extraer(src, idioma, alProgresar, opciones = {}) {
    ocupados++; clearTimeout(reloj);
    try { return await extraerYa(src, idioma, alProgresar, opciones); } finally { ocupados--; usar(); }
  }

  async function extraerYa(src, idioma, alProgresar, { codigo = false } = {}) {
    avisar = alProgresar || (() => {});
    const bmp = await cargar(src);
    const img = preparar(bmp, medir(bmp), codigo);
    // El código se escribe con letras latinas: sin detectar idioma.
    if (codigo) return { ...(await reconocer(img, 'codigo', true)), idioma: 'eng', alfabeto: 'Latin' };
    if (idioma !== 'auto') return { ...(await reconocer(img, idioma)), idioma };

    let elegido = 'spa+eng';
    let alfabeto = 'Latin';
    let r = await reconocer(img, elegido);
    const latino = idiomaLatino(r.texto);
    // Dudosa = poca confianza, o palabras que no parecen de ningún idioma latino
    // (por ejemplo ruso leído como "CBeT", con letras latinas parecidas).
    if (r.confianza < BUENA || !latino) {
      avisar({ texto: 'Detectando idioma', progreso: 0 });
      let otro = null;
      try { otro = await detectarAlfabeto(bmp); } catch (e) { /* pocas letras */ }
      const cod = POR_ALFABETO[otro];
      if (cod && cod !== 'spa+eng') {
        const r2 = await reconocer(img, cod);
        // Otro alfabeto gana solo con una lectura claramente mejor, salvo que el texto latino
        // tenga la pinta de letras confundidas (mayúsculas en medio de las palabras).
        const margen = !latino && pareceConfundido(r.texto) ? -10 : 10;
        if (r2.texto && r2.confianza > r.confianza + margen) { r = r2; elegido = cod; alfabeto = otro; }
      }
    }
    if (elegido === 'spa+eng') {
      if (latino && latino !== 'spa' && latino !== 'eng') {
        // El diccionario del idioma propio acierta los acentos (à, ê, ß…).
        const r2 = await reconocer(img, latino);
        if (r2.confianza >= r.confianza - 10) { r = r2; elegido = latino; }
      } else if (latino) {
        elegido = latino;
      }
    }
    return { ...r, idioma: elegido, alfabeto };
  }

  // Deja listo el lector (de texto o de código) mientras la persona recorta.
  function prepararLector(codigo) {
    usar();
    trabajador(codigo ? 'codigo' : 'spa+eng').catch(() => {});
  }

  return { extraer, preparar: prepararLector };
})();
