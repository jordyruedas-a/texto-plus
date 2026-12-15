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

  const ANTES_SIGNO_CJK = new RegExp(`(?<=[${CJK}])[ \\t]+(?=[?!.,:;？！。，：；])`, 'g');

  const SIGNO_TRAS_CJK = new RegExp(`(?<=[${CJK}])[?!,:;]`, 'g');

  function limpiar(texto) {
    return texto.replace(ESPACIOS_CJK, '').replace(ANTES_SIGNO_CJK, '')
      // Signos de teclado pegados a letras chinas o japonesas: van en su forma de ancho completo.
      .replace(SIGNO_TRAS_CJK, (c) => ({ '?': '？', '!': '！', ',': '，', ':': '：', ';': '；' })[c]).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
      // Restos de orillas y rayas (bordes de cajas, cosas del video): renglones de puras rayitas y una rayita
      // suelta después del punto final.
      .replace(/^[\s|!ilI:;.,'"`~_\-—–]*$/gm, (m) => (/[|!ilI]/.test(m) && m.trim().length <= 4 ? '' : m))
      .replace(/([.!?…])[ \t]+[|!ilI]{1,2}[ \t]*$/gm, '$1')
      .replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '')
      // La "I" mayúscula sola (inglés) sale como barra: "| never", "|'m".
      .replace(/(^|[\s"(¿¡])\|(?=\s+\p{L}|['’]\p{Ll})/gmu, '$1I')
      // Arroba de un correo leída como Q, © o @ con espacio: "ventas Qejemplo.com".
      .replace(/([\w.+-]+)(\s?)[Q©®]\s?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})\b/g, (t, u, esp, d) =>
        (/^(com|net|org|edu|gob|gov|io|mx|es|co|ar|cl)$/.test(d.split('.').pop()) && (!esp || /^[a-z0-9._+-]+$/.test(u)) ? `${u}@${d}` : t))
      .trim();
  }

  // ---- Código: reconstruye la sangría y los espacios a partir de la posición de cada palabra ----

  // Comillas y guiones tipográficos que el lector confunde con los del teclado.
  function teclado(t) {
    return t.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[«»]/g, (x) => (x === '«' ? '<<' : '>>'));
  }

  // Confusiones típicas de las fuentes de código: el cero con barra o punto sale como ©, Ø o θ,
  // y una llave de cierre sola en su renglón sale como J.
  // Una O suelta donde va un número (después de =, return, operadores o junto a dígitos) es un cero.
  function simbolos(t) {
    return t
      .replace(/[©®ØøθΘ⊘∅]/g, '0')
      // Llave de cierre sola en su renglón: sale como J, H, h, y, j o "hs".
      .replace(/^(\s*)(?:[JHhyj]|hs|J\}|\}J)\s*$/, '$1}')
      .replace(/(?<=[=<>+\-*/%(,[:]\s*|\breturn\s+|\d)O(?=[\s;,)\]:.]|\d|$)/g, '0')
      .replace(/(?<=\d)O|O(?=\d)/g, '0')
      // "o" suelta donde va un número: "return o", "= o;", "> o:".
      .replace(/(?<=(?:[=<>+\-*/%(,[]|\breturn)\s*)o(?=\s*[;,)\]:]|\s*$)/g, '0')
      // Cero con barra leído como @ donde va un número ("i = @;").
      .replace(/(?<=[=<>+\-*/%(,[]\s*)@(?=\s*[;,)\]]|\s*$)/g, '0')
      .replace(/S\$?\{(?=\w)/g, '${')            // plantilla ${...} leída como S{
      .replace(/<(\/?)[1lI|][1il|I]>/g, '<$1li>') // <li> leído como <1i> o <11>
      // Cadena con ${...} entre comillas: en JavaScript solo funciona entre acentos graves (el lector no los ve).
      .replace(/(['"`])([^'"`\n]*\$\{[^}\n]*\}[^'"`\n]*)(['"`])/g, '`$2`');
  }

  // Ajustes que dependen de todo el archivo. En lenguajes con llaves y punto y coma (JS, Java, C, PHP…),
  // un renglón que termina en ")" o en un nombre seguido de ":" casi siempre era ";".
  function ajustarArchivo(lineas) {
    const conPuntoYComa = lineas.filter((l) => /;\s*$/.test(l)).length;
    const conLlave = lineas.filter((l) => /[{}]\s*$/.test(l)).length;
    if (conPuntoYComa >= 2 && conLlave >= 1) {
      lineas = lineas.map((l) => (/^\s*(case\b|default\b|public:|private:|protected:)/.test(l) || /\?/.test(l) ? l : l.replace(/([)\]\w'"])\s*:$/, '$1;')));
    }
    return lineas;
  }



  // Lee los píxeles de la imagen que recibió el lector, para buscar guiones bajos que no reconoció.
  function rayaBaja(imagen) {
    if (!imagen || !imagen.getContext) return () => false;
    const w = imagen.width, h = imagen.height;
    const d = imagen.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const oscuro = (x, y) => d[(y * w + x) * 4] < 140;
    // ¿Hay un trazo horizontal que cruce la celda en la franja de abajo del renglón,
    // y la parte de arriba de la celda está vacía?
    return (x0, x1, yArriba, y0, y1) => {
      x0 = Math.max(0, Math.round(x0)); x1 = Math.min(w - 1, Math.round(x1));
      y0 = Math.max(0, Math.round(y0)); y1 = Math.min(h - 1, Math.round(y1));
      if (x1 - x0 < 2) return false;
      for (let y = Math.max(0, Math.round(yArriba)); y < y0; y++) {
        let n = 0;
        for (let x = x0; x <= x1; x++) if (oscuro(x, y)) n++;
        if (n > (x1 - x0 + 1) * 0.25) return false;
      }
      for (let y = y0; y <= y1; y++) {
        let n = 0;
        for (let x = x0; x <= x1; x++) if (oscuro(x, y)) n++;
        if (n >= (x1 - x0 + 1) * 0.7) return true;
      }
      return false;
    };
  }

  // Fuente de ancho fijo: cada letra cae en una columna. Ajusta origen y ancho de columna con todas las letras
  // (mínimos cuadrados) y devuelve null si las letras no siguen una rejilla (fuente proporcional).
  function ajustarRejilla(lineas, ca0) {
    const sims = lineas.flatMap((l) => l.sims);
    if (!sims.length) return null;
    if (sims.length < 6) return null; // muy pocas letras para medir la rejilla: se arma por huecos
    // Ancho de columna inicial: distancia entre centros de letras vecinas dentro de una palabra.
    const pasos = [];
    for (const l of lineas) for (let i = 1; i < l.sims.length; i++) {
      const a = l.sims[i - 1], b = l.sims[i];
      if (a.w === b.w && a.t.length === 1) pasos.push(b.cx - a.cx);
    }
    let ca = mediana(pasos.filter((x) => x > ca0 * 0.6 && x < ca0 * 1.5)) || ca0;
    let org = Math.min(...lineas.map((l) => l.sims[0].cx));
    let tope = 12;
    for (let it = 0; it < 6; it++) {
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const s of sims) {
        const c = Math.round((s.cx - org) / ca);
        if (c > tope) continue;
        n++; sx += c; sy += s.cx; sxx += c * c; sxy += c * s.cx;
      }
      const den = n * sxx - sx * sx;
      if (n >= 4 && den > 0) {
        const nca = (n * sxy - sx * sy) / den;
        if (nca > ca * 0.8 && nca < ca * 1.25) { ca = nca; org = (sy - ca * sx) / n; }
      }
      tope *= 3;
    }
    const res = mediana(sims.map((s) => { const c = (s.cx - org) / ca; return Math.abs(c - Math.round(c)); }));
    return res <= 0.2 ? { ca, org } : null;
  }

  // Arma un renglón poniendo cada letra en su columna; las columnas vacías son espacios o guiones bajos.
  function renglonEnRejilla(l, rj, raya, sig) {
    const alto = l.y1 - l.y0;
    // La franja de abajo no puede meterse en el renglón siguiente (fuentes con renglones muy juntos).
    const fondoRaya = Math.min(l.y1 + alto * 0.3, sig ? sig.y0 - 1 : Infinity);
    const xCol = (c) => rj.org + rj.ca * c;
    const esRaya = (c) => raya(xCol(c) - rj.ca * 0.42, xCol(c) + rj.ca * 0.42, l.y0 + alto * 0.1, l.y1 - alto * 0.3, fondoRaya);
    let t = '';
    // Rellena hasta la columna c: guiones bajos donde hay raya; si no, espacios (o nada, dentro de una palabra).
    const rellenar = (c, espacios) => {
      while (t.length < c) {
        const r = esRaya(t.length);
        if (!r && !espacios) return;
        t += r ? '_' : ' ';
      }
    };
    // Columna donde empieza cada palabra: mediana de (columna medida de cada letra - su lugar en la palabra);
    // una letra con la caja corrida (la "g" con su cola) no la mueve.
    // Dos letras en el mismo lugar (el lector vio "06" en un solo "0"): se queda la primera.
    const sims = l.sims.filter((s, i, a) => !(i && a[i - 1].w === s.w && s.t.length === 1 && Math.abs(s.cx - a[i - 1].cx) < rj.ca * 0.4));
    const inicio = new Map();
    {
      const porPalabra = new Map();
      for (const s of sims) {
        const v = porPalabra.get(s.w) || { k: 0, cols: [] };
        v.cols.push((s.cx - rj.org) / rj.ca - (s.t.length - 1) / 2 - v.k);
        v.k += s.t.length;
        porPalabra.set(s.w, v);
      }
      // Las primeras letras mandan (después puede haber un espacio que el lector se tragó); si no coinciden
      // entre sí, la primera.
      for (const [w, v] of porPalabra) {
        const c = v.cols.slice(0, 3);
        inicio.set(w, Math.round(Math.max(...c) - Math.min(...c) <= 0.6 ? mediana(c) : c[0]));
      }
    }
    let palabra = -1;
    for (const s of sims) {
      const pos = (s.cx - rj.org) / rj.ca - (s.t.length - 1) / 2; // columna medida (con decimales)
      const nueva = s.w !== palabra;
      palabra = s.w;
      // Letra pegada a guiones bajos ("__i") en una sola caja ancha.
      const c0 = Math.max(0, Math.round((s.x0 - rj.org) / rj.ca + 0.3)), c1 = Math.round((s.x1 - rj.org) / rj.ca - 0.3);
      let col = null;
      if (s.t.length === 1 && c1 - c0 >= 1 && c1 - c0 <= 4 && c0 >= t.length) {
        const rayas = [];
        for (let k = c0; k <= c1; k++) rayas.push(esRaya(k));
        const libre = rayas.indexOf(false);
        if (libre >= 0 && rayas.some(Boolean)) col = c0 + libre;
      }
      if (col == null) {
        // Entre palabras basta media columna de hueco; dentro de una palabra hace falta casi una entera
        // (las cajas de las letras bailan un poco).
        col = nueva ? inicio.get(s.w) : pos - t.length >= 0.8 ? Math.round(pos) : t.length;
      }
      if (col > t.length) rellenar(col, nueva || col - t.length >= 1);
      t += s.t;
    }
    return t;
  }

  function armarCodigo(data, imagen) {
    const raya = rayaBaja(imagen);
    const lineas = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
      const ws = l.words.filter((w) => w.text.trim());
      const sims = ws.flatMap((w, iw) => (w.symbols || []).filter((x) => x.text.trim()).map((x) => ({
        t: x.text.normalize('NFKC'), w: iw, cx: (x.bbox.x0 + x.bbox.x1) / 2, x0: x.bbox.x0, x1: x.bbox.x1,
      })));
      if (ws.length) lineas.push({ y0: l.bbox.y0, y1: l.bbox.y1, ws, sims });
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

    const rj = lineas.every((l) => l.sims.length) ? ajustarRejilla(lineas, ca) : null;
    if (globalThis.DEPURAR) console.log('REJILLA', JSON.stringify({ ca, rj }));
    const salida = [];
    lineas.forEach((l, i) => {
      if (i) {
        const vacios = Math.min(2, Math.round((l.y0 - lineas[i - 1].y0) / paso) - 1);
        for (let k = 0; k < vacios; k++) salida.push('');
      }
      if (rj) { salida.push(simbolos(teclado(renglonEnRejilla(l, rj, raya, lineas[i + 1]))).replace(/\s+$/, '')); return; }
      // Entre la tinta de dos palabras hay los espacios reales más ~0.4 paso de márgenes de las letras.
      // Si el lector partió algo sin espacio real ("promedio(" "numeros"), sale 0 y se vuelve a juntar.
      // Dentro de una palabra del lector puede haber espacios que no vio ("x=1" en "x = 1"): un hueco entre
      // letras mayor que el ancho típico de una letra es un espacio.
      const anchoLetra = mediana(l.ws.flatMap((w) => (w.symbols || []).map((x) => x.bbox.x1 - x.bbox.x0))) || ca * 0.6;
      const textoPalabra = (w) => {
        const ss = (w.symbols || []).filter((x) => x.text.trim());
        if (ss.length < 2 || ss.map((x) => x.text).join('') !== w.text) return w.text;
        let r = ss[0].text;
        for (let k = 1; k < ss.length; k++) r += (ss[k].bbox.x0 - ss[k - 1].bbox.x1 > anchoLetra * 0.9 ? ' ' : '') + ss[k].text;
        return r;
      };
      let t = textoPalabra(l.ws[0]);
      for (let j = 1; j < l.ws.length; j++) {
        const hueco = (l.ws[j].bbox.x0 - l.ws[j - 1].bbox.x1) / ca;
        t += ' '.repeat(Math.max(0, Math.round(hueco - 0.4))) + textoPalabra(l.ws[j]);
      }
      salida.push(simbolos(teclado(' '.repeat(sangria[i]) + t)).replace(/\s+$/, ''));
    });
    return ajustarArchivo(salida).join('\n');
  }

  async function reconocer(imagen, idioma, codigo) {
    const w = await trabajador(idioma);
    // Código: un solo bloque de renglones (no columnas), sin juntar espacios.
    if (codigo) {
      await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_blacklist: '©®™¢£¥§¶°±µ¬¦' });
    } else {
      // Sin buscar texto vertical (salvo en idiomas verticales): una columna de números de renglón
      // ("1." "2." "3."…) se leía como una palabra vertical sin sentido.
      await w.setParameters({ tessedit_pageseg_mode: imagen.columnas === false ? '6' : '3', textord_tabfind_vertical_text: /_vert/.test(idioma) ? '1' : '0' });
    }
    let { data } = await w.recognize(imagen, {}, { text: true, blocks: !!codigo });
    // Pocas letras (una palabra suelta, un título): el análisis de página se rinde ("too few characters");
    // se lee como un bloque de renglones.
    // Si no salió nada, se prueba la otra forma de leer la página y, al final, como un solo renglón.
    const primero = imagen.columnas === false ? '6' : '3';
    for (const psm of [primero === '6' ? '3' : '6', '7']) {
      if (codigo || (data.text || '').trim()) break;
      await w.setParameters({ tessedit_pageseg_mode: psm });
      ({ data } = await w.recognize(imagen, {}, { text: true }));
    }
    const texto = codigo ? armarCodigo(data, imagen) : limpiar(data.text || '');
    return { texto, confianza: Math.round(data.confidence || 0) };
  }

  // "CBeT", "HeyueHbe": así sale el ruso leído con letras latinas.
  function pareceConfundido(texto) {
    const palabras = texto.match(/\p{L}{3,}/gu) || [];
    if (!palabras.length) return false;
    const raras = palabras.filter((p) => /\p{Ll}\p{Lu}/u.test(p)).length;
    return raras / palabras.length >= 0.3;
  }

  const ASIATICOS = ['jpn', 'chi_sim', 'kor'];

  // Confianza a partir de la cual una lectura se da por buena y no se prueba nada más.
  const BUENA = 75;
  // Confianza con la que una versión de la imagen se da por buena y no se prueban las demás.
  const BUENA_VARIANTE = 82;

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

  // Puntaje de una lectura: la confianza del lector, castigando las lecturas que se comieron texto
  // (una variante que solo ve 3 letras puede salir "muy segura").
  const largo = (t) => (t || '').replace(/\s/g, '').length;
  function mejor(a, b) {
    if (!a || !a.texto) return b;
    if (!b || !b.texto) return a;
    const n = Math.max(largo(a.texto), largo(b.texto));
    // Cada letra de menos resta; la primera versión (la limpia) gana los empates cercanos.
    const p = (r) => r.confianza - 100 * (1 - largo(r.texto) / n) + (r.variante === 'limpia' ? 3 : 0);
    return p(b) > p(a) ? b : a;
  }

  // Lee probando las variantes de la imagen (limpia → brillante → gris) hasta tener una lectura buena.
  async function leerVariantes(prep, idioma, codigo, desde = null) {
    let r = desde;
    for (const [nombre, hacer] of prep.variantes) {
      if (r && r.texto && r.confianza >= BUENA_VARIANTE) break;
      // La imagen cruda solo sirve de respaldo de una lectura que sí encontró letras.
      if (nombre === 'gris' && !(r && (r.texto.match(/\p{L}/gu) || []).length >= 3)) continue;
      // Tope de tiempo: con una lectura en mano no se siguen probando versiones para siempre.
      if (r && r.texto && Date.now() - prep.inicio > 12000) break;
      if (codigo && nombre === 'brillante') continue; // el código tiene colores: solo-blanco se come palabras
      if (r && r.variante === nombre) continue;
      let img;
      try { img = prep.imagenes[nombre] ??= hacer(); } catch (e) { img = null; }
      if (!img) continue;
      const x = await reconocer(img, idioma, codigo);
      x.variante = nombre; x.img = img;
      if (globalThis.DEPURAR) console.log('VARIANTE', nombre, idioma, x.confianza, JSON.stringify(x.texto.slice(0, 80)));
      r = mejor(r, x);
    }
    return r || { texto: '', confianza: 0 };
  }

  async function extraerYa(src, idioma, alProgresar, { codigo = false } = {}) {
    avisar = alProgresar || (() => {});
    const bmp = await cargar(src);
    const prep = IMAGEN.preparar(bmp, codigo);
    prep.imagenes = {};
    prep.inicio = Date.now();
    if (bmp.close) bmp.close();
    // Una lectura con confianza bajísima es ruido (texturas, fotos): mejor nada que basura.
    const fin = (r, extra) => ({ texto: r.confianza < 30 && !codigo ? '' : r.texto, confianza: r.confianza, ...extra });
    // El código se escribe con letras latinas: sin detectar idioma.
    if (codigo) return fin(await leerVariantes(prep, 'codigo', true), { idioma: 'eng', alfabeto: 'Latin' });
    if (idioma !== 'auto') return fin(await leerVariantes(prep, idioma), { idioma });

    let elegido = 'spa+eng';
    let alfabeto = 'Latin';
    const soloLimpia = { ...prep, variantes: prep.variantes.slice(0, 1) };
    // 1) Español+inglés con la imagen limpia. Si sale buena y latina, listo.
    let r = await leerVariantes(soloLimpia, elegido);
    const latino = idiomaLatino(r.texto);
    // Dudosa = poca confianza, o palabras que no parecen de ningún idioma latino
    // (por ejemplo ruso leído como "CBeT", con letras latinas parecidas).
    if (r.confianza < BUENA || !latino) {
      // 2) Otros alfabetos, con la misma imagen limpia.
      avisar({ texto: 'Detectando idioma', progreso: 0 });
      let otro = null;
      try { otro = await detectarAlfabeto(r.img || bmp); } catch (e) { /* pocas letras */ }
      if (globalThis.DEPURAR) console.log('VARIANTE alfabeto', otro);
      const cod = POR_ALFABETO[otro];
      // Con pocas letras la detección se equivoca entre asiáticos (chino → "japonés", coreano → "griego"):
      // si la lectura latina es mala, también se prueban los tres.
      const candidatos = new Set();
      if (cod && cod !== 'spa+eng') candidatos.add(cod);
      if (ASIATICOS.includes(cod) || (!latino && r.confianza < 60) || r.confianza < 50) ASIATICOS.forEach((c) => candidatos.add(c));
      let alt = null;
      for (const c of candidatos) {
        const r2 = await leerVariantes(soloLimpia, c);
        if (globalThis.DEPURAR) console.log('VARIANTE candidato', c, r2.confianza);
        if (r2.texto && (!alt || r2.confianza > alt.r.confianza)) alt = { r: r2, c };
      }
      // 3) Las otras versiones de la imagen en latino (subtítulos sobre video), salvo que otro alfabeto
      //    ya haya salido clarísimo.
      if (!alt || alt.r.confianza < 85) r = await leerVariantes(prep, elegido, false, r);
      if (alt) {
        // Otro alfabeto gana solo con una lectura claramente mejor, salvo que el texto latino
        // tenga la pinta de letras confundidas (mayúsculas en medio de las palabras).
        const margen = !idiomaLatino(r.texto) && pareceConfundido(r.texto) ? -10 : 10;
        if (alt.r.confianza > r.confianza + margen) {
          r = alt.r; elegido = alt.c;
          alfabeto = alt.c === cod ? otro : { jpn: 'Japanese', chi_sim: 'Han', kor: 'Hangul' }[alt.c] || otro;
        }
      }
    }
    // Si sigue dudosa, se prueban las otras versiones de la imagen con el idioma elegido.
    r = await leerVariantes(prep, elegido, false, r);
    if (elegido === 'spa+eng') {
      const lat = idiomaLatino(r.texto);
      if (lat && lat !== 'spa' && lat !== 'eng' && r.img) {
        // El diccionario del idioma propio acierta los acentos (à, ê, ß…).
        const r2 = await reconocer(r.img, lat);
        if (r2.confianza >= r.confianza - 10) { r = { ...r2, img: r.img }; elegido = lat; }
      } else if (lat) {
        elegido = lat;
      }
    }
    return fin(r, { idioma: elegido, alfabeto });
  }

  // Deja listo el lector (de texto o de código) mientras la persona recorta.
  function prepararLector(codigo) {
    usar();
    trabajador(codigo ? 'codigo' : 'spa+eng').catch(() => {});
  }

  return { extraer, preparar: prepararLector, _cargar: cargar, _armarCodigo: armarCodigo };
})();
