// Texto+ (selector de área): muestra encima de la página la foto tomada al hacer clic
// (así un video queda congelado) y deja arrastrar un rectángulo sobre el texto.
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
      box-shadow: 0 0 0 2px #22d3ee, 0 0 0 9999px rgba(8, 10, 20, .55); }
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
    button:focus-visible { outline: 2px solid #22d3ee; outline-offset: 1px; }
    button.cerrar { width: 32px; height: 32px; padding: 0; display: grid; place-items: center; }
    .ocupado .barra .texto::before { content: ""; display: inline-block; width: 10px; height: 10px; margin-right: 8px;
      border: 2px solid #22d3ee; border-right-color: transparent; border-radius: 50%; animation: gira .7s linear infinite; }
    @keyframes gira { to { transform: rotate(360deg); } }
    @media (max-width: 520px) { .texto { display: none; } button { padding: 10px 14px; } }
    @media (prefers-reduced-motion: reduce) { .barra { animation: none; } }
  `;

  let host = null;

  function cerrar() {
    if (host) host.remove();
    host = null;
    window.removeEventListener('keydown', teclas, true);
  }

  function teclas(e) {
    if (!host) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); }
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

  function svgMarca() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.classList.add('marca');
    const defs = document.createElementNS(ns, 'defs');
    const g = document.createElementNS(ns, 'linearGradient');
    g.id = 'tp-g'; g.setAttribute('x1', '0'); g.setAttribute('y1', '0'); g.setAttribute('x2', '1'); g.setAttribute('y2', '1');
    for (const [o, c] of [['0', '#22d3ee'], ['1', '#8b5cf6']]) {
      const s = document.createElementNS(ns, 'stop'); s.setAttribute('offset', o); s.setAttribute('stop-color', c); g.append(s);
    }
    defs.append(g); svg.append(defs);
    const r = document.createElementNS(ns, 'rect');
    Object.entries({ width: 64, height: 64, rx: 16, fill: 'url(#tp-g)' }).forEach(([k, v]) => r.setAttribute(k, v));
    const p = document.createElementNS(ns, 'path');
    Object.entries({ d: 'M14 24v-8a2 2 0 0 1 2-2h8M40 14h8a2 2 0 0 1 2 2v8M50 40v8a2 2 0 0 1-2 2h-8M24 50h-8a2 2 0 0 1-2-2v-8M24 25h16M32 25v16',
      fill: 'none', stroke: '#fff', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
      .forEach(([k, v]) => p.setAttribute(k, v));
    svg.append(r, p);
    return svg;
  }

  async function seleccionar(dataUrl) {
    cerrar();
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
    texto.textContent = 'Arrastra sobre el texto que quieres copiar';
    const todo = document.createElement('button');
    todo.textContent = 'Toda la pantalla';
    const x = document.createElement('button');
    x.className = 'cerrar';
    x.title = 'Cancelar (Esc)';
    x.setAttribute('aria-label', 'Cancelar');
    x.textContent = '✕';
    barra.append(svgMarca(), texto, todo, x);
    capa.append(lienzo, velo, sel, barra);
    raiz.append(estilo, capa);
    document.documentElement.append(host);
    window.addEventListener('keydown', teclas, true);

    // La foto mide ventana × densidad de píxeles; se convierte de CSS a píxeles de la foto.
    const escalaX = () => foto.width / capa.clientWidth;
    const escalaY = () => foto.height / capa.clientHeight;

    async function terminar(r) {
      capa.classList.add('ocupado');
      texto.textContent = 'Preparando…';
      const sx = Math.max(0, Math.round(r.x * escalaX()));
      const sy = Math.max(0, Math.round(r.y * escalaY()));
      const sw = Math.min(foto.width - sx, Math.round(r.w * escalaX()));
      const sh = Math.min(foto.height - sy, Math.round(r.h * escalaY()));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      c.getContext('2d').drawImage(lienzo, sx, sy, sw, sh, 0, 0, sw, sh);
      const img = c.toDataURL('image/png');
      try {
        await api.storage.local.set({ pendiente: { img, titulo: document.title, url: location.href } });
        await api.runtime.sendMessage({ tipo: 'abrir-resultado' });
      } finally {
        cerrar();
      }
    }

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
  });
})();
