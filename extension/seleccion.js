// Texto+ (selector de área): muestra encima de la página la foto tomada al hacer clic
// (así un video queda congelado) y deja arrastrar un rectángulo sobre el texto.
// Al soltar, el recorte se lee, el texto se copia solo y aparece un aviso "Texto copiado".
// Todo vive dentro de un Shadow DOM para que los estilos de la página no lo afecten.
(() => {
  if (window.__textoPlusListo) return;
  window.__textoPlusListo = true;
  const api = globalThis.browser || globalThis.chrome;

  const CSS = `
    :host { all: initial; }
    .capa { position: fixed; left: 0; top: 0; width: 100vw; height: 100vh; z-index: 2147483647;
      cursor: crosshair; touch-action: none; user-select: none; -webkit-user-select: none;
      font: 14px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow: hidden; }
    canvas.foto { position: absolute; inset: 0; width: 100%; height: 100%; }
    .velo { position: absolute; inset: 0; background: rgba(8, 10, 20, .55); transition: opacity .15s; }
    .sel { position: absolute; display: none; border-radius: 6px;
      box-shadow: 0 0 0 2px #3b82f6, 0 0 0 9999px rgba(8, 10, 20, .55); }
    .sel::after { content: attr(data-medida); position: absolute; right: 0; bottom: -26px;
      background: #0f1220; color: #cbd5e1; font-size: 11px; padding: 3px 7px; border-radius: 6px; white-space: nowrap; }
    .barra { position: absolute; top: 14px; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 6px; padding: 6px 6px 6px 12px; max-width: calc(100vw - 24px);
      background: rgba(15, 18, 32, .92); color: #e2e8f0; border: 1px solid rgba(148, 163, 184, .18);
      border-radius: 999px; box-shadow: 0 10px 30px rgba(0, 0, 0, .35); cursor: default;
      backdrop-filter: blur(8px); animation: entra .18s ease-out; }
    @keyframes entra { from { opacity: 0; transform: translate(-50%, -6px); } }
    .marca { width: 22px; height: 22px; flex: none; }
    .texto { padding: 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    button { all: unset; cursor: pointer; padding: 8px 12px; border-radius: 999px; font-weight: 600;
      white-space: nowrap; color: #e2e8f0; background: rgba(148, 163, 184, .14); }
    button:hover { background: rgba(148, 163, 184, .24); }
    button:focus-visible { outline: 2px solid #3b82f6; outline-offset: 1px; }
    button.cerrar { width: 32px; height: 32px; padding: 0; display: grid; place-items: center; }
    .modo { display: flex; padding: 3px; gap: 2px; border-radius: 999px; background: rgba(148, 163, 184, .14); }
    .modo button { padding: 5px 11px; background: transparent; color: #94a3b8; font-weight: 600;
      transition: background .15s, color .15s; }
    .modo button:hover { background: rgba(148, 163, 184, .16); color: #e2e8f0; }
    .modo button[aria-pressed="true"] { background: #3b82f6; color: #fff; }
    .modo button .ico { font: 600 12px ui-monospace, "Cascadia Code", Consolas, monospace; margin-right: 5px; opacity: .85; }
    @media (max-width: 520px) { .texto { display: none; } button { padding: 10px 14px; } .modo button { padding: 7px 11px; } }
    @media (prefers-reduced-motion: reduce) { .modo button { transition: none; } }
    @media (prefers-reduced-motion: reduce) { .barra { animation: none; } }
  `;

  const CSS_AVISO = `
    :host { all: initial; }
    .aviso { position: fixed; left: 50%; bottom: 24px; z-index: 2147483647; transform: translateX(-50%);
      display: flex; align-items: center; gap: 10px; max-width: min(420px, calc(100vw - 32px));
      padding: 10px 16px; border-radius: 12px; background: #111827; color: #f9fafb;
      font: 500 14px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      box-shadow: 0 8px 24px rgba(0, 0, 0, .3); animation: sube .18s ease-out; }
    @keyframes sube { from { opacity: 0; transform: translate(-50%, 8px); } }
    .aviso.sale { opacity: 0; transform: translate(-50%, 8px); transition: opacity .2s, transform .2s; }
    .icono { width: 18px; height: 18px; flex: none; display: grid; place-items: center; }
    .gira { width: 14px; height: 14px; border: 2px solid #60a5fa; border-right-color: transparent;
      border-radius: 50%; animation: gira .7s linear infinite; }
    @keyframes gira { to { transform: rotate(360deg); } }
    .linea { display: flex; flex-direction: column; min-width: 0; }
    .muestra { color: #9ca3af; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    button { all: unset; cursor: pointer; padding: 6px 10px; margin-left: 4px; border-radius: 8px;
      background: #3b82f6; color: #fff; font-weight: 600; white-space: nowrap; }
    button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 1px; }
    textarea { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; }
    @media (prefers-reduced-motion: reduce) { .aviso, .gira { animation: none; } }
  `;

  let host = null;
  let atajoModo = null;

  function cerrar() {
    if (host) host.remove();
    host = null;
    atajoModo = null;
    window.removeEventListener('keydown', teclas, true);
  }

  function teclas(e) {
    if (!host) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); }
    // C: cambia entre Texto y Código.
    if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && !e.altKey && atajoModo) {
      e.preventDefault(); e.stopPropagation(); atajoModo();
    }
  }

  async function decodificar(dataUrl) {
    // Sin fetch ni <img>: así no lo bloquea la política de seguridad (CSP) de la página.
    const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  }

  // En Android (y con algunos videos acelerados) la foto de la pestaña sale sin el video.
  // Se pinta encima el cuadro actual de cada video visible, si el navegador permite leerlo.
  function pintarVideos(g, ex, ey) {
    for (const v of document.querySelectorAll('video')) {
      if (!v.videoWidth || v.readyState < 2) continue;
      const r = v.getBoundingClientRect();
      if (r.width < 2 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue;
      try {
        const prueba = document.createElement('canvas');
        prueba.width = prueba.height = 4;
        const pg = prueba.getContext('2d');
        pg.drawImage(v, 0, 0, 4, 4);
        // Falla si el video es de otro sitio sin permiso (CORS). Si sale transparente
        // (Firefox Android), no se pinta para no borrar lo que sí salió en la foto.
        const px = pg.getImageData(0, 0, 4, 4).data;
        if (!px.some((x, i) => i % 4 === 3 && x > 0)) continue;
      } catch (e) { continue; }
      // Rectángulo donde se ve la imagen dentro del elemento (object-fit: contain por defecto).
      const ajuste = getComputedStyle(v).objectFit;
      let w = r.width, h = r.height;
      if (ajuste !== 'fill') {
        const k = (ajuste === 'cover' ? Math.max : Math.min)(r.width / v.videoWidth, r.height / v.videoHeight);
        w = v.videoWidth * k; h = v.videoHeight * k;
      }
      const x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
      g.save();
      g.beginPath();
      g.rect(r.left * ex, r.top * ey, r.width * ex, r.height * ey);
      g.clip();
      g.drawImage(v, x * ex, y * ey, w * ex, h * ey);
      g.restore();
    }
  }

  // Aviso chiquito abajo al centro: "Leyendo texto…" y luego "Texto copiado".
  let aviso = null;
  function mostrarAviso({ titulo, muestra = '', cargando = false, boton = null, segundos = 0 }) {
    if (!aviso) {
      const h = document.createElement('texto-plus-aviso');
      const raiz = h.attachShadow({ mode: 'closed' });
      const estilo = document.createElement('style');
      estilo.textContent = CSS_AVISO;
      const caja = document.createElement('div');
      caja.className = 'aviso';
      caja.setAttribute('role', 'status');
      raiz.append(estilo, caja);
      document.documentElement.append(h);
      aviso = { h, raiz, caja, reloj: 0 };
    }
    clearTimeout(aviso.reloj);
    const { caja } = aviso;
    caja.classList.remove('sale');
    caja.replaceChildren();
    const icono = document.createElement('span');
    icono.className = 'icono';
    if (cargando) icono.append(Object.assign(document.createElement('span'), { className: 'gira' }));
    else icono.textContent = boton ? '' : '✓';
    if (!cargando && !boton) icono.style.color = '#4ade80';
    const linea = document.createElement('span');
    linea.className = 'linea';
    linea.append(Object.assign(document.createElement('span'), { textContent: titulo }));
    if (muestra) linea.append(Object.assign(document.createElement('span'), { className: 'muestra', textContent: muestra }));
    caja.append(icono, linea);
    if (boton) {
      const b = document.createElement('button');
      b.textContent = boton.texto;
      b.addEventListener('click', boton.accion);
      caja.append(b);
    }
    if (segundos) aviso.reloj = setTimeout(quitarAviso, segundos * 1000);
  }
  function quitarAviso() {
    if (!aviso) return;
    const a = aviso;
    aviso = null;
    a.caja.classList.add('sale');
    setTimeout(() => a.h.remove(), 220);
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) { /* sin permiso o sin foco: se intenta a la antigua */ }
    const raiz = aviso ? aviso.raiz : document.body;
    const t = document.createElement('textarea');
    t.value = texto;
    raiz.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.remove();
    return ok;
  }

  async function leer(img, codigo) {
    const nombre = codigo ? 'Código' : 'Texto';
    mostrarAviso({ titulo: codigo ? 'Leyendo código…' : 'Leyendo texto…', cargando: true });
    let r;
    try {
      r = await api.runtime.sendMessage({ tipo: 'leer', img, codigo });
    } catch (e) {
      r = { ok: false, error: String(e && e.message || e) };
    }
    if (!r || !r.ok) {
      mostrarAviso({ titulo: 'No se pudo leer el texto', muestra: r && r.error || '', boton: null, segundos: 4 });
      aviso.caja.querySelector('.icono').textContent = '✕';
      aviso.caja.querySelector('.icono').style.color = '#f87171';
      return;
    }
    const texto = r.texto || '';
    if (!texto) {
      mostrarAviso({ titulo: 'No encontré texto en el recorte', segundos: 3 });
      aviso.caja.querySelector('.icono').textContent = '–';
      aviso.caja.querySelector('.icono').style.color = '#fbbf24';
      return;
    }
    const muestra = texto.replace(/\s+/g, ' ').slice(0, 80);
    if (await copiar(texto)) {
      mostrarAviso({ titulo: nombre + ' copiado', muestra, segundos: 2.5 });
    } else {
      // El navegador no dejó copiar sin un toque: se pide uno.
      mostrarAviso({ titulo: nombre + ' listo', muestra, boton: { texto: 'Copiar', accion: async (e) => {
        e.stopPropagation();
        if (await copiar(texto)) mostrarAviso({ titulo: nombre + ' copiado', muestra, segundos: 2 });
      } } });
    }
  }

  // Mismo dibujo que icons/logo.svg: esquinas de recorte y una T.
  const MARCA = 'M10 22V12a2 2 0 0 1 2-2h10M42 10h10a2 2 0 0 1 2 2v10M54 42v10a2 2 0 0 1-2 2H42M22 54H12a2 2 0 0 1-2-2V42M23 24h18M32 24v18';
  function svgMarca() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '5 5 54 54');
    svg.classList.add('marca');
    const p = document.createElementNS(ns, 'path');
    Object.entries({ d: MARCA, fill: 'none', stroke: '#60a5fa', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
      .forEach(([k, v]) => p.setAttribute(k, v));
    svg.append(p);
    return svg;
  }

  async function seleccionar(dataUrl) {
    cerrar();
    if (aviso) { clearTimeout(aviso.reloj); aviso.h.remove(); aviso = null; }
    const foto = await decodificar(dataUrl);
    host = document.createElement('texto-plus-selector');
    const raiz = host.attachShadow({ mode: 'closed' });
    const estilo = document.createElement('style');
    estilo.textContent = CSS;
    const capa = document.createElement('div');
    capa.className = 'capa';
    const lienzo = document.createElement('canvas');
    lienzo.className = 'foto';
    lienzo.width = foto.width; lienzo.height = foto.height;
    const g = lienzo.getContext('2d');
    g.drawImage(foto, 0, 0);
    pintarVideos(g, foto.width / innerWidth, foto.height / innerHeight);
    const velo = document.createElement('div');
    velo.className = 'velo';
    const sel = document.createElement('div');
    sel.className = 'sel';

    const barra = document.createElement('div');
    barra.className = 'barra';
    const texto = document.createElement('span');
    texto.className = 'texto';

    // Texto o Código (respeta la sangría). Se recuerda la última elección.
    let codigo = false;
    let elegido = false; // la persona ya tocó el interruptor: no se pisa con lo guardado
    const modo = document.createElement('div');
    modo.className = 'modo';
    modo.setAttribute('role', 'group');
    modo.setAttribute('aria-label', 'Qué vas a copiar');
    const botonModo = (icono, nombre, valor, ayuda) => {
      const b = document.createElement('button');
      b.title = ayuda;
      b.append(Object.assign(document.createElement('span'), { className: 'ico', textContent: icono }), nombre);
      b.addEventListener('click', (e) => { e.stopPropagation(); ponerModo(valor, true); });
      return b;
    };
    const bTexto = botonModo('Aa', 'Texto', false, 'Texto normal: une los renglones de cada párrafo');
    const bCodigo = botonModo('{ }', 'Código', true, 'Código: respeta la sangría, los espacios y los renglones (tecla C)');
    modo.append(bTexto, bCodigo);
    function ponerModo(valor, guardar) {
      codigo = valor;
      bTexto.setAttribute('aria-pressed', String(!valor));
      bCodigo.setAttribute('aria-pressed', String(valor));
      texto.textContent = valor ? 'Arrastra sobre el código que quieres copiar' : 'Arrastra sobre el texto que quieres copiar';
      if (guardar) {
        elegido = true;
        Promise.resolve(api.storage.local.set({ codigo: valor })).catch(() => {});
        if (valor) Promise.resolve(api.runtime.sendMessage({ tipo: 'preparar', codigo: true })).catch(() => {});
      }
    }
    ponerModo(false, false);
    // La última elección se aplica en cuanto llega, sin retrasar la aparición del selector.
    Promise.resolve(api.storage.local.get('codigo'))
      .then((d) => { if (!elegido && d && d.codigo) ponerModo(true, false); })
      .catch(() => {});

    const todo = document.createElement('button');
    todo.textContent = 'Toda la pantalla';
    const x = document.createElement('button');
    x.className = 'cerrar';
    x.title = 'Cancelar (Esc)';
    x.setAttribute('aria-label', 'Cancelar');
    x.textContent = '✕';
    barra.append(svgMarca(), texto, modo, todo, x);
    capa.append(lienzo, velo, sel, barra);
    raiz.append(estilo, capa);
    document.documentElement.append(host);
    window.addEventListener('keydown', teclas, true);

    // La foto mide ventana × densidad de píxeles; se convierte de CSS a píxeles de la foto.
    const escalaX = () => foto.width / capa.clientWidth;
    const escalaY = () => foto.height / capa.clientHeight;

    async function terminar(r) {
      const sx = Math.max(0, Math.round(r.x * escalaX()));
      const sy = Math.max(0, Math.round(r.y * escalaY()));
      const sw = Math.min(foto.width - sx, Math.round(r.w * escalaX()));
      const sh = Math.min(foto.height - sy, Math.round(r.h * escalaY()));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      c.getContext('2d').drawImage(lienzo, sx, sy, sw, sh, 0, 0, sw, sh);
      const img = c.toDataURL('image/png');
      cerrar();
      await leer(img, codigo);
    }
    atajoModo = () => ponerModo(!codigo, true);

    x.addEventListener('click', (e) => { e.stopPropagation(); cerrar(); });
    todo.addEventListener('click', (e) => {
      e.stopPropagation();
      terminar({ x: 0, y: 0, w: capa.clientWidth, h: capa.clientHeight });
    });
    barra.addEventListener('pointerdown', (e) => e.stopPropagation());

    let inicio = null;
    capa.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      inicio = { x: e.clientX, y: e.clientY };
      capa.setPointerCapture(e.pointerId);
      velo.style.opacity = '0';
      sel.style.display = 'block';
      dibujar(e);
    });
    function rect(e) {
      const x1 = Math.min(inicio.x, e.clientX), y1 = Math.min(inicio.y, e.clientY);
      return { x: x1, y: y1, w: Math.abs(e.clientX - inicio.x), h: Math.abs(e.clientY - inicio.y) };
    }
    function dibujar(e) {
      const r = rect(e);
      Object.assign(sel.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      sel.dataset.medida = `${Math.round(r.w * escalaX())} × ${Math.round(r.h * escalaY())}`;
    }
    capa.addEventListener('pointermove', (e) => { if (inicio) dibujar(e); });
    const soltar = (e) => {
      if (!inicio) return;
      const r = rect(e);
      inicio = null;
      if (r.w < 8 || r.h < 8) { sel.style.display = 'none'; velo.style.opacity = '1'; return; }
      terminar(r);
    };
    capa.addEventListener('pointerup', soltar);
    capa.addEventListener('pointercancel', () => { inicio = null; sel.style.display = 'none'; velo.style.opacity = '1'; });
  }

  api.runtime.onMessage.addListener((msg, _remitente, responder) => {
    if (msg && msg.tipo === 'seleccionar') {
      seleccionar(msg.img);
      responder(true); // confirma al fondo que el selector se abrió
    }
    if (msg && msg.tipo === 'progreso' && aviso && msg.texto) {
      mostrarAviso({ titulo: msg.texto + '…', cargando: true });
    }
  });
})();
