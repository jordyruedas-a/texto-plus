// Limpieza de la imagen antes de leerla. El lector (Tesseract) lee bien letras oscuras sobre fondo blanco liso,
// de buen tamaño y con aire alrededor; casi nunca es así una captura de pantalla:
//   - temas oscuros, botones de color, degradados, subtítulos sobre el video;
//   - bordes de otras cajas que se colaron en el recorte (un marco oscuro deja al lector "en blanco");
//   - letras de 9 px o de 160 px.
// Aquí cada píxel se compara con el fondo de SU zona (mediana local), así da igual si el texto es claro u
// oscuro; luego se agrupan las manchas, se quitan las que no son letras (marcos, líneas, fotos) y se dibuja
// todo como letra negra sobre blanco, al tamaño que mejor lee el lector y con margen.
const IMAGEN = (() => {
  const MAX_PX = 3.2e6;     // resolución máxima de trabajo (más es gasto sin ganancia)
  const MAX_SALIDA = 9e6;   // tamaño máximo de la imagen que recibe el lector (más solo lo hace lento)

  const mediana = (v) => {
    if (!v.length) return 0;
    const s = Float64Array.from(v).sort();
    return s[s.length >> 1];
  };

  function lienzo(w, h, blanco = true) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    const g = c.getContext('2d', { willReadFrequently: true });
    if (blanco) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    return [c, g];
  }

  // Luminancia y "color" (diferencia entre canales) de cada píxel, a resolución de trabajo.
  function leerPixeles(bmp) {
    const k = Math.min(1, Math.sqrt(MAX_PX / (bmp.width * bmp.height)));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const [, g] = lienzo(w, h, false);
    g.drawImage(bmp, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const lum = new Uint8Array(w * h), cro = new Uint8Array(w * h);
    for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
      const r = d[i], v = d[i + 1], a = d[i + 2];
      lum[j] = (r * 77 + v * 150 + a * 29) >> 8;
      cro[j] = Math.max(r, v, a) - Math.min(r, v, a);
    }
    return { w, h, k, lum, cro };
  }

  // Quita de las orillas las franjas lisas (renglones o columnas de un solo color): márgenes y bordes de otras
  // cajas que se colaron en el recorte. Se repite porque al quitar columnas pueden quedar renglones lisos.
  function recortarOrillas(px) {
    let { w, h, lum, cro } = px;
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
    // Liso y del mismo color que lo ya quitado de ese lado (así el trazo de una "H" pegada al borde no cuenta).
    const color = {};
    const liso = (vals, lado) => {
      const s = Float64Array.from(vals).sort();
      const med = s[s.length >> 1];
      if (color[lado] !== undefined && Math.abs(color[lado] - med) > 24) return false;
      // Liso de verdad: casi ningún píxel se aparta (una llave "}" sola en el renglón ya cuenta como tinta).
      let n = 0;
      for (const v of vals) if (Math.abs(v - med) > 36) n++;
      if (n > (vals.length > 400 ? vals.length * 0.002 : 0)) return false; // un solo píxel de letra ya cuenta
      color[lado] = med;
      return true;
    };
    const fila = (y) => { const v = []; for (let x = x0; x <= x1; x++) v.push(lum[y * w + x]); return v; };
    const col = (x) => { const v = []; for (let y = y0; y <= y1; y++) v.push(lum[y * w + x]); return v; };
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      const antes = x0 + y0 + x1 + y1;
      while (y0 < y1 && liso(fila(y0), 'arriba')) y0++;
      while (y1 > y0 && liso(fila(y1), 'abajo')) y1--;
      while (x0 < x1 && liso(col(x0), 'izq')) x0++;
      while (x1 > x0 && liso(col(x1), 'der')) x1--;
      if (x0 + y0 + x1 + y1 === antes) break;
    }
    if (x1 - x0 < 2 || y1 - y0 < 2) return null; // imagen lisa: no hay texto
    // Se devuelve 1 px de orilla (aire para el borde suave de las letras) solo si es del mismo color que el
    // fondo de adentro; si era el borde de otra caja, una letra pegada a él se fundiría con el marco.
    const med = (v) => Float64Array.from(v).sort()[v.length >> 1];
    const igual = (lado, v) => color[lado] !== undefined && Math.abs(color[lado] - med(v)) <= 24;
    const nx0 = x0 > 0 && igual('izq', col(x0)) ? x0 - 1 : x0, nx1 = x1 < w - 1 && igual('der', col(x1)) ? x1 + 1 : x1;
    const ny0 = y0 > 0 && igual('arriba', fila(y0)) ? y0 - 1 : y0, ny1 = y1 < h - 1 && igual('abajo', fila(y1)) ? y1 + 1 : y1;
    x0 = nx0; x1 = nx1; y0 = ny0; y1 = ny1;
    const nw = x1 - x0 + 1, nh = y1 - y0 + 1;
    if (nw === w && nh === h) return px;
    const nl = new Uint8Array(nw * nh), nc = new Uint8Array(nw * nh);
    for (let y = 0; y < nh; y++) {
      nl.set(lum.subarray((y + y0) * w + x0, (y + y0) * w + x0 + nw), y * nw);
      nc.set(cro.subarray((y + y0) * w + x0, (y + y0) * w + x0 + nw), y * nw);
    }
    return { w: nw, h: nh, k: px.k, lum: nl, cro: nc };
  }

  // Manchas conectadas (8 vecinos) de una máscara. Devuelve etiquetas y cajas.
  function manchas(mask, w, h) {
    const lab = new Int32Array(w * h);
    const pila = new Int32Array(w * h);
    const lista = [];
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i] || lab[i]) continue;
      const id = lista.length + 1;
      let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0;
      pila[n++] = i; lab[i] = id;
      while (n) {
        const p = pila[--n];
        const y = (p / w) | 0, x = p - y * w;
        area++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            const q = yy * w + xx;
            if (mask[q] && !lab[q]) { lab[q] = id; pila[n++] = q; }
          }
        }
      }
      lista.push({ x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, area, quitar: false });
    }
    return { lab, lista };
  }

  // Alto típico de una letra entre las manchas (descarta las que no tienen forma de letra).
  function altoLetra(lista, W, H) {
    const altos = [];
    for (const m of lista) {
      if (m.quitar || m.h < 3 || (m.h > H * 0.7 && m.w > W * 0.5) || m.w > m.h * 3 || m.area < 4) continue;
      altos.push(m.h);
    }
    return altos.length >= 2 ? mediana(altos) : 0;
  }

  // Fondo de cada zona: mediana de luminancia en una ventana grande (en una versión reducida de la imagen).
  // La mediana respeta los bordes entre zonas (un botón azul dentro de una página blanca).
  // base: color de fondo de la imagen (o null). Si en la ventana hay bastante de ese color, ese es el fondo:
  // así las letras muy gruesas o muy juntas (Impact, títulos) no se confunden con el fondo.
  function fondoLocal(lum, w, h, radio, base = null) {
    const d = Math.max(1, Math.round(radio / 6));
    const cw = Math.ceil(w / d), ch = Math.ceil(h / d);
    const chico = new Uint8Array(cw * ch);
    // Muestras sueltas (no promedios): cada muestra es fondo o tinta, nunca una mezcla gris que engañe a la mediana.
    const m = d >> 1;
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
      chico[cy * cw + cx] = lum[Math.min(h - 1, cy * d + m) * w + Math.min(w - 1, cx * d + m)];
    }
    const r = 6;
    const fondo = new Uint8Array(cw * ch);
    const hist = new Int32Array(256);
    for (let cy = 0; cy < ch; cy++) {
      hist.fill(0);
      let total = 0;
      const ya = Math.max(0, cy - r), yb = Math.min(ch - 1, cy + r);
      const col = (cx, s) => { for (let y = ya; y <= yb; y++) hist[chico[y * cw + cx]] += s; total += s * (yb - ya + 1); };
      for (let cx = 0; cx <= Math.min(cw - 1, r); cx++) col(cx, 1);
      for (let cx = 0; cx < cw; cx++) {
        if (cx > 0) {
          if (cx + r < cw) col(cx + r, 1);
          if (cx - r - 1 >= 0) col(cx - r - 1, -1);
        }
        if (base !== null) {
          let cerca = 0;
          for (let v = Math.max(0, base - 30); v <= Math.min(255, base + 30); v++) cerca += hist[v];
          if (cerca >= total * 0.1) { fondo[cy * cw + cx] = base; continue; }
        }
        let acum = 0, v = 0;
        const mitad = total / 2;
        while (v < 255 && acum + hist[v] <= mitad) acum += hist[v++];
        fondo[cy * cw + cx] = v;
      }
    }
    return (x, y) => fondo[Math.min(ch - 1, (y / d) | 0) * cw + Math.min(cw - 1, (x / d) | 0)];
  }

  // Quita las manchas que no son letras: marcos y bordes, líneas separadoras, fotos e íconos grandes, polvo.
  // esquinas: true si las esquinas pueden ser restos de la página alrededor de una caja redondeada
  // (la orilla del recorte es de otro color que el fondo de la caja).
  function filtrar(lista, hl, W, H, lab, esquinasFuera = false) {
    // ¿La mancha ocupa el píxel mismo de una esquina de la imagen?
    const esquinas = lab && esquinasFuera ? new Set([lab[0], lab[W - 1], lab[(H - 1) * W], lab[H * W - 1]]) : new Set();
    lista.forEach((m, i) => {
      const esquina = () => esquinas.has(i + 1);
      const borde = m.x0 === 0 || m.y0 === 0 || m.x1 === W - 1 || m.y1 === H - 1;
      const llenado = m.area / (m.w * m.h);
      if (m.area < 3 && hl > 8) m.quitar = true;                                   // polvo
      else if (m.h > hl * 3.5 && m.w > hl * 3.5 && (llenado < 0.12 || (m.h > H * 0.6 && m.w > W * 0.6 && m.h > hl * 6))) m.quitar = true; // marco, foto grande
      else if (m.w > hl * 8 && m.h < hl * 0.4) m.quitar = true;                    // línea horizontal
      else if (m.h > hl * 4 && m.w < hl * 0.35) m.quitar = true;                   // línea vertical
      // Esquina redondeada de un botón o caja: pedacito pegado a dos orillas que se tocan.
      // (lo que queda fuera de un cuarto de círculo llena ~21 % de su caja; una letra, bastante más).
      else if (esquina() && m.w < hl * 1.2 && m.h < hl * 1.2 && (llenado < 0.6 || (m.w < hl * 0.5 && m.h < hl * 0.5))) m.quitar = true;
      else if (borde && (m.w > W * 0.85 || m.h > H * 0.85) && (m.h > hl * 2.2 || m.w > hl * 12)) m.quitar = true; // borde de otra caja
    });
  }

  // Dibuja las manchas aceptadas como tinta negra (con su intensidad, para bordes suaves) sobre blanco,
  // escaladas y con margen.
  function dibujar(px, lab, lista, fuerza, hl, objetivo) {
    const { w, h } = px;
    const img = new ImageData(w, h);
    const o = img.data;
    o.fill(255);
    // Si lo que quedó como "letras" cubre casi media imagen, no es texto (ruido, textura, foto): no se lee.
    // Ruido o textura: muchísimas manchas que cubren casi media imagen, o casi puras motitas. En un texto, la
    // mayoría de las manchas son letras de alto parecido a hl (un título grueso al ras sí puede cubrir mucho,
    // pero son pocas manchas).
    let tinta = 0, n = 0, chicas = 0;
    for (const m of lista) { if (m.quitar) continue; tinta += m.area; n++; if (m.h < hl * 0.5 && m.w < hl * 0.5) chicas++; }
    if (!tinta || (n > 60 && tinta > w * h * 0.42) || (n > 150 && chicas > n * 0.5)) return null;
    for (let i = 0, j = 0; j < lab.length; i += 4, j++) {
      let id = lab[j];
      if (!id || lista[id - 1].quitar) {
        // Borde suave junto a una letra: se conserva para que no queden dientes.
        id = 0;
        const y = (j / w) | 0, x = j - y * w;
        if (x > 0 && lab[j - 1] && !lista[lab[j - 1] - 1].quitar) id = 1;
        else if (x < w - 1 && lab[j + 1] && !lista[lab[j + 1] - 1].quitar) id = 1;
        else if (y > 0 && lab[j - w] && !lista[lab[j - w] - 1].quitar) id = 1;
        else if (y < h - 1 && lab[j + w] && !lista[lab[j + w] - 1].quitar) id = 1;
        if (!id) continue;
      }
      const v = 255 - fuerza(j);
      o[i] = o[i + 1] = o[i + 2] = v;
    }
    let f = hl > 60 ? 48 / hl : objetivo / hl; // letras enormes: se achican, pero no tanto
    // Letras de buen tamaño se dejan igual (reescalar sin necesidad emborrona).
    if (f > 0.8 && f < 1.25) f = 1;
    f = Math.max(f, 12 / hl); // nunca letras de menos de 12 px
    f = Math.min(f, 6, Math.sqrt(MAX_SALIDA / (w * h)));
    const sep = separarRenglones(img);
    const H2 = sep.height;
    const [src, gs] = lienzo(w, H2, false);
    gs.putImageData(sep, 0, 0);
    const m = Math.round(Math.max(12, hl * f * 1.2));
    const [c, g] = lienzo(w * f + 2 * m, H2 * f + 2 * m);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, m, m, w * f, H2 * f);
    c.escala = f / px.k; c.margen = m; c.altoLetra = hl * f;
    c.columnas = hayColumnas(sep, hl);
    return c;
  }

  // ¿El texto va en varias columnas (periódico, dos paneles)? Se busca una calle vertical en blanco, ancha
  // (más de 2 letras) y de arriba abajo, entre tinta a ambos lados. El hueco entre "1." y el texto no cuenta.
  function hayColumnas(img, hl) {
    const { width: w, height: h, data } = img;
    const con = new Uint8Array(w);
    for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (data[i] < 160) con[x] = 1;
    let x0 = 0, x1 = w - 1;
    while (x0 < w && !con[x0]) x0++;
    while (x1 > x0 && !con[x1]) x1--;
    let run = 0;
    for (let x = x0; x <= x1; x++) {
      if (con[x]) { if (run > hl * 2.5) return true; run = 0; } else run++;
    }
    return false;
  }

  // Renglones casi pegados (fuentes con poco interlineado): el lector los mezcla. Si entre renglones queda
  // poco aire, se agrega espacio blanco entre cada uno (solo se mueve en vertical; el orden no cambia).
  function separarRenglones(img) {
    const { width: w, height: h, data } = img;
    const tinta = new Uint32Array(h);
    for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (data[i] < 160) tinta[y]++;
    const bandas = [];
    let ini = -1;
    for (let y = 0; y <= h; y++) {
      const hay = y < h && tinta[y] > 0;
      if (hay && ini < 0) ini = y;
      if (!hay && ini >= 0) { if (y - ini >= 3) bandas.push([ini, y]); ini = -1; }
    }
    if (bandas.length < 2) return img;
    const altos = bandas.map(([a, b]) => b - a).sort((x, y) => x - y);
    const alto = altos[altos.length >> 1];
    const huecos = [];
    for (let i = 1; i < bandas.length; i++) huecos.push(bandas[i][0] - bandas[i - 1][1]);
    huecos.sort((x, y) => x - y);
    if (huecos[huecos.length >> 1] >= alto * 0.3) return img;
    const extra = Math.round(alto * 0.45);
    const corte = bandas.slice(1).map(([a], i) => Math.round((bandas[i][1] + a) / 2)); // mitad de cada hueco
    const out = new ImageData(w, h + extra * corte.length);
    out.data.fill(255);
    let desde = 0, destino = 0;
    for (const y of [...corte, h]) {
      out.data.set(data.subarray(desde * w * 4, y * w * 4), destino * w * 4);
      destino += y - desde + extra;
      desde = y;
    }
    return out;
  }

  // Prepara la imagen. Devuelve una lista de variantes (funciones perezosas) de la más probable a la menos:
  //   'limpia': contraste con el fondo de cada zona (sirve para casi todo);
  //   'brillante': solo lo blanco y sin color (subtítulos con contorno sobre el video);
  //   'gris': la imagen en gris (invertida si el fondo es oscuro), por si la limpieza se comió algo.
  function preparar(bmp, codigo) {
    const crudo = leerPixeles(bmp);
    // Color de fondo según la orilla del recorte (antes de quitarle márgenes): si la orilla es casi toda de un
    // color, ese es el fondo, aunque las letras ocupen más que el fondo (títulos gruesos recortados al ras).
    let base = null;
    {
      const hb = new Uint32Array(64);
      let n = 0;
      const sumar = (i) => { hb[crudo.lum[i] >> 2]++; n++; };
      for (let x = 0; x < crudo.w; x++) { sumar(x); sumar((crudo.h - 1) * crudo.w + x); }
      for (let y = 1; y < crudo.h - 1; y++) { sumar(y * crudo.w); sumar(y * crudo.w + crudo.w - 1); }
      let b = 0;
      for (let i = 1; i < 64; i++) if (hb[i] > hb[b]) b = i;
      const vecinos = hb[b] + (hb[b - 1] || 0) + (hb[b + 1] || 0);
      if (vecinos >= n * 0.6) base = b * 4 + 2;
    }
    const px = recortarOrillas(crudo);
    if (!px) return { variantes: [], altoLetra: 0, vacia: true };
    const { w, h, lum, cro } = px;
    const objetivo = codigo ? 26 : 22; // alto de letra ideal para el lector (el código tiene símbolos finos)

    // 1) Primera idea del tamaño de letra con el color de fondo más común.
    const hist = new Uint32Array(256);
    for (let i = 0; i < lum.length; i++) hist[lum[i]]++;
    let moda = 0;
    for (let v = 1; v < 256; v++) if (hist[v] > hist[moda]) moda = v;
    // El fondo de la orilla manda si en la imagen hay bastante de ese color (si no, la orilla era otra caja).
    if (base !== null) {
      let cerca = 0;
      for (let v = Math.max(0, base - 30); v <= Math.min(255, base + 30); v++) cerca += hist[v];
      if (cerca >= lum.length * 0.2) moda = base;
    }
    const m0 = new Uint8Array(w * h);
    for (let i = 0; i < lum.length; i++) m0[i] = Math.abs(lum[i] - moda) > 40 ? 1 : 0;
    const a0 = manchas(m0, w, h);
    const h0 = altoLetra(a0.lista, w, h) || 12;

    const fuera = base !== null && Math.abs(base - moda) > 40;
    let cache = null, hubo = false;
    const limpia = () => {
      // 2) Contraste contra el fondo local.
      const fondo = fondoLocal(lum, w, h, Math.max(14, Math.min(220, h0 * 4, Math.min(w, h) * 0.6)), moda === base ? base : null);
      const con = new Uint8Array(w * h);
      const mask = new Uint8Array(w * h);
      for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) {
        const c = Math.abs(lum[j] - fondo(x, y));
        con[j] = c;
        mask[j] = c > 32 ? 1 : 0;
      }
      const { lab, lista } = manchas(mask, w, h);
      if (!lista.length) return null;
      const hl1 = altoLetra(lista, w, h) || h0;
      filtrar(lista, hl1, w, h, lab, fuera);
      const hl = altoLetra(lista, w, h) || hl1;
      // Intensidad de tinta relativa al contraste más fuerte de su mancha (texto gris claro también queda negro).
      const pico = new Uint8Array(lista.length + 1);
      for (let j = 0; j < lab.length; j++) if (lab[j] && con[j] > pico[lab[j]]) pico[lab[j]] = con[j];
      const fuerza = (j) => {
        let id = lab[j];
        if (!id) {
          const y = (j / w) | 0, x = j - y * w;
          id = (x > 0 && lab[j - 1]) || (x < w - 1 && lab[j + 1]) || (y > 0 && lab[j - w]) || (y < h - 1 && lab[j + w]) || 0;
        }
        const p = Math.max(48, pico[id] || 255);
        return Math.min(255, Math.round((con[j] / (p * 0.75)) * 255));
      };
      cache = { lab, lista, hl };
      const c = dibujar(px, lab, lista, fuerza, hl, objetivo);
      if (c) hubo = true;
      return c;
    };

    const brillante = () => {
      // Letras blancas con contorno oscuro (subtítulos): lo casi blanco que está rodeado de oscuro.
      let tope = 255;
      for (let acum = 0; tope > 0 && acum < lum.length * 0.004; tope--) acum += hist[tope];
      if (tope < 170) return null;
      const umbral = Math.max(160, tope - 35);
      const mask = new Uint8Array(w * h);
      let n = 0;
      for (let i = 0; i < lum.length; i++) if (lum[i] >= umbral && cro[i] < 60) { mask[i] = 1; n++; }
      if (n < 30 || n > lum.length * 0.8) return null;
      // Oscuro cerca (a 3 px o menos): el contorno o la sombra de la letra.
      const limite = Math.min(110, umbral - 90);
      const cerca = new Uint8Array(w * h);
      const R = 3;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (lum[y * w + x] >= limite) continue;
        for (let yy = Math.max(0, y - R); yy <= Math.min(h - 1, y + R); yy++) cerca.fill(1, yy * w + Math.max(0, x - R), yy * w + Math.min(w - 1, x + R) + 1);
      }
      const { lab, lista } = manchas(mask, w, h);
      const orilla = new Uint32Array(lista.length + 1), conContorno = new Uint32Array(lista.length + 1);
      for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) {
        const id = lab[j];
        if (!id) continue;
        if ((x > 0 && !mask[j - 1]) || (x < w - 1 && !mask[j + 1]) || (y > 0 && !mask[j - w]) || (y < h - 1 && !mask[j + w])) {
          orilla[id]++;
          if (cerca[j]) conContorno[id]++;
        }
      }
      lista.forEach((m, i) => { if (!orilla[i + 1] || conContorno[i + 1] < orilla[i + 1] * 0.6) m.quitar = true; });
      const hl1 = altoLetra(lista, w, h);
      if (!hl1) return null;
      filtrar(lista, hl1, w, h, lab, fuera);
      for (const m of lista) if (m.h < hl1 * 0.25 && m.w < hl1 * 0.25 && m.area < 6) m.quitar = true;
      if (!lista.some((m) => !m.quitar)) return null;
      const hl = altoLetra(lista, w, h) || hl1;
      return dibujar(px, lab, lista, (j) => (lab[j] ? 255 : Math.max(0, lum[j] - umbral + 60) * 2), hl, objetivo);
    };

    // Contraste contra el color de fondo más común de toda la imagen: es la mejor cuando el recorte es de un
    // solo fondo y las letras son tan gruesas o están tan juntas que confunden al fondo local (títulos enormes).
    const global = () => {
      const { lab, lista } = a0;
      if (!lista.length) return null;
      filtrar(lista, h0, w, h, lab, fuera);
      if (!lista.some((m) => !m.quitar)) return null;
      const hl = altoLetra(lista, w, h) || h0;
      const c = dibujar(px, lab, lista, (j) => Math.min(255, Math.round((Math.abs(lum[j] - moda) / 160) * 255)), hl, objetivo);
      if (c) hubo = true;
      return c;
    };

    const gris = () => {
      // Solo como respaldo de una limpieza que sí encontró letras (en ruido o fotos no hay nada que leer).
      if (!hubo) return null;
      const oscuro = moda < 110;
      const img = new ImageData(w, h);
      for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
        const v = oscuro ? 255 - lum[j] : lum[j];
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
      }
      const hl = h0;
      let f = hl > 60 ? 48 / hl : objetivo / hl;
      if (f > 0.8 && f < 1.25) f = 1;
      f = Math.min(Math.max(f, 12 / hl), 6, Math.sqrt(MAX_SALIDA / (w * h)));
      const [src, gs] = lienzo(w, h, false);
      gs.putImageData(img, 0, 0);
      const mg = Math.round(Math.max(12, hl * f));
      const [c, g] = lienzo(w * f + 2 * mg, h * f + 2 * mg, false);
      g.fillStyle = oscuro ? `rgb(${255 - moda},${255 - moda},${255 - moda})` : `rgb(${moda},${moda},${moda})`;
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, mg, mg, w * f, h * f);
      c.escala = f / px.k; c.margen = mg; c.altoLetra = hl * f;
      return c;
    };

    return { variantes: [['limpia', limpia], ['global', global], ['brillante', brillante], ['gris', gris]], altoLetra: h0 / px.k };
  }

  return { preparar, _interno: { leerPixeles, manchas, fondoLocal, recortarOrillas } };
})();
