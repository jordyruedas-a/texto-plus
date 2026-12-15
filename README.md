<p align="center">
  <img src="docs/portada.png" alt="Texto+: recorta el texto de lo que ves y queda copiado" width="100%">
</p>

<p align="center">
  <img alt="Versión" src="https://img.shields.io/badge/versión-1.3.0-3b82f6">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-1c1c1f">
  <img alt="Navegadores" src="https://img.shields.io/badge/Chrome%20·%20Edge%20·%20Firefox%20·%20Firefox%20Android-compatible-3b82f6">
  <img alt="OCR local" src="https://img.shields.io/badge/OCR-Tesseract.js%20(local)-0ea5e9">
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-blue">
</p>

**Texto+** copia el texto de cualquier cosa que estés viendo en el navegador:
el subtítulo de un video, un cartel en una foto, un meme, una diapositiva o una página que no deja seleccionar.

1. Toca el botón **Texto+** (o pulsa <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>). La pantalla se congela, así que el cuadro del video no se escapa.
2. Arrastra un rectángulo sobre el texto.
3. Aparece el aviso **Texto copiado**. Pégalo donde quieras con <kbd>Ctrl</kbd>+<kbd>V</kbd>.

Todo pasa en la misma página: no se abren pestañas ni ventanas.

- Funciona en **Chrome, Edge, Opera, Firefox y Firefox para Android**.
- Lee **más de 45 idiomas** y **detecta solo** en cuál está el texto (español, inglés, francés, alemán, ruso, japonés, chino, coreano, árabe…).
- **Todo se procesa en tu dispositivo.** Las imágenes no se suben a ningún servidor.

<p align="center">
  <img src="docs/seleccion.png" alt="Recortando el subtítulo de un video con Texto+" width="80%"><br>
  <sub>1. Recorta el texto. La imagen se congela al tocar el botón.</sub>
</p>

<p align="center">
  <img src="docs/copiado.png" alt="Aviso Texto copiado al pie de la página" width="80%"><br>
  <sub>2. El texto queda en el portapapeles y aparece el aviso abajo.</sub>
</p>

<p align="center">
  <img src="docs/android-selector.png" alt="Texto+ en Firefox para Android" width="260"><br>
  <sub>En Firefox para Android: menú ⋮ → Extensiones → Texto+, y arrastra con el dedo.</sub>
</p>

## Novedades de la 1.3.0: lee bien casi cualquier captura

Antes la imagen se pasaba al lector casi tal cual, y fallaba justo en lo más común de una pantalla:
el **modo oscuro**, los **botones de color** y el **código en VS Code** salían en blanco, y si el recorte tomaba el borde
de otra caja el lector "no veía" nada. Ahora cada imagen pasa por una limpieza (`extension/imagen.js`):

1. Quita de las orillas las franjas lisas (márgenes y bordes de otras cajas que se colaron en el recorte).
2. Compara cada píxel con el fondo de **su** zona (mediana local), así da igual si la letra es clara u oscura.
3. Agrupa las manchas y quita las que no son letras: marcos, líneas, esquinas redondeadas, fotos, ruido.
4. Dibuja todo como letra negra sobre blanco, al tamaño que mejor lee el lector, con margen, y separa
   los renglones que vienen muy pegados.
5. Si la lectura sale dudosa prueba otras versiones (solo lo blanco con contorno, para subtítulos; el fondo de toda
   la imagen, para títulos muy gruesos; la imagen en gris) y se queda con la más segura.

En **modo Código** cada letra se acomoda en su columna (las fuentes de código son de ancho fijo), así que la sangría,
los espacios y los guiones bajos `_` salen de la posición real de las letras. Además corrige confusiones típicas:
llave `}` leída como `J`/`H`/`h`, cero leído como `O`/`o`/`@`, `<li>` leído como `<1i>`, `${...}` y `;` al final.

Con chino o coreano en textos cortos la detección del alfabeto se equivocaba; ahora, si la lectura latina es mala,
prueba también japonés, chino y coreano.

**Banco de pruebas** (`pruebas/banco`, 40 casos en Chromium con el lector real, a 100 %, 125 % y 200 % de escala):

| | 1.2.1 | 1.3.0 |
|---|---|---|
| Precisión media (100 %) | 69.7 % | 99.5 % |
| Casos perfectos (100 %) | 18 de 33 | 33 de 40 |
| Modo oscuro, botones, código en tema oscuro | vacío | correcto |

Casos: Segoe, Arial 11 px gris, Times, Georgia cursiva, Verdana, Impact, títulos de 160 px, modo oscuro, botón,
amarillo sobre rojo, bajo contraste, degradado, subtítulos (con contorno, sobre video y en caja), Comic Sans,
letra manuscrita, 9 px, mayúsculas espaciadas, correos y enlaces, japonés, chino, coreano y código
(Python, JavaScript, JSON, Java, HTML, SQL, Bash; temas claros, oscuros y con colores de sintaxis).
`pruebas/banco/estres.js` intenta romperlo: imagen de 1 px, lisa, transparente, ruido, foto sin texto, JPEG malo,
pantalla completa, 5000×3000, lecturas simultáneas, imagen dañada. Ruido y fotos sin texto devuelven vacío
(no basura) y en poco tiempo.

Lo que todavía puede fallar: un carácter suelto en símbolos muy parecidos (`'` contra `"`, triples comillas de Python),
acentos dentro de código (el lector de código no usa diccionario) y subtítulos encima de otro texto.

## Qué puede leer

| Dónde está el texto | Cómo |
|---|---|
| Página web (aunque no deje seleccionar) | Botón **Texto+** y recortar |
| Imagen dentro de una página | Botón **Texto+** y recortar |
| Video (YouTube, cursos, clases) | Botón **Texto+** y recortar. El cuadro se congela al tocar el botón |
| Toda la pantalla de la pestaña | Botón **Texto+** → **Toda la pantalla** |
| Código (editores, tutoriales, videos de programación) | En la barra elige **{ } Código** (o pulsa <kbd>C</kbd>) y recorta |

También está en el clic derecho (en PC): **Extraer texto de la pantalla**. Para cancelar, pulsa <kbd>Esc</kbd> o toca ✕.

### Modo Código

En la barra del selector hay dos opciones: **Aa Texto** (une los renglones de cada párrafo) y **{ } Código**. En modo Código el texto copiado **respeta la sangría** (2 o 4 espacios, según el archivo), los espacios entre palabras y los renglones vacíos, en cualquier lenguaje. Funciona con temas claros y oscuros. Texto+ recuerda la última opción que elegiste.

El modo Código lee en inglés para acertar mejor los números y los símbolos: los acentos de comentarios en español pueden salir sin tilde.

### Límites conocidos

- **Videos con DRM** (Netflix, Disney+, Prime Video): el navegador los muestra en negro en cualquier captura, así que no se pueden leer.
- **Videos en Firefox para Android:** Android dibuja el video en una capa aparte que las extensiones no pueden fotografiar
  (probado en Firefox 161). Las páginas y las imágenes sí se leen.
- **Páginas del navegador** (ajustes, tienda de extensiones, pestaña nueva): el navegador no deja dibujar encima.
  El botón muestra un **!** rojo unos segundos.
- La letra a mano y el texto muy chico o borroso salen con errores. Si eso pasa, recorta un área más ajustada al texto.

### Memoria

El lector (Tesseract en WebAssembly + el idioma) ocupa decenas de MB. Desde la 1.2.1 se apaga solo tras 90 s sin
uso y se vuelve a crear al leer otra vez (1–2 s más; el idioma ya está guardado y no se descarga de nuevo). En Firefox
esto importa porque el fondo de la extensión es una página que no se cierra.

## Cómo detecta el idioma

1. **Primero español e inglés.** Lee el recorte una sola vez con español e inglés, que es lo más común.
   Si la lectura sale clara, termina ahí: tarda unos 2 segundos.
2. **Otro idioma latino.** Busca palabras frecuentes y letras típicas (ñ, ç, ß, ã…). Si el texto es francés, alemán,
   portugués, italiano, neerlandés o catalán, lo vuelve a leer con ese idioma para acertar los acentos.
3. **Otro alfabeto.** Solo si la lectura salió dudosa revisa qué letras hay (cirílicas, árabes, japonesas, chinas, coreanas…)
   y lo lee con ese idioma. El otro alfabeto gana solo si su lectura es claramente mejor, así un texto en español
   no termina con letras rusas.
4. **Tamaño.** Si la lectura salió dudosa y las letras son chicas, relee con la imagen ampliada.

El lector de español e inglés se prepara mientras recortas, así que al soltar ya está listo.

La primera vez que se usa un idioma, el navegador baja su diccionario (1 a 4 MB) desde cdn.jsdelivr.net y lo guarda.
Mientras tanto el aviso dice qué está haciendo (*Descargando idioma…*). Después funciona sin internet.

## Instalar

### Chrome, Edge, Opera, Brave

1. Descarga `texto-plus-1.3.0.zip` de [Releases](../../releases) y descomprímelo.
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta descomprimida, la que contiene `manifest.json`.
4. Opcional: fija el botón con el ícono de rompecabezas 🧩.

### Firefox (PC)

- **Para probar:** `about:debugging` → **Este Firefox** → **Cargar complemento temporal** → elige `texto-plus-1.3.0.xpi`.
  Se quita al cerrar Firefox.
- **Permanente:** Firefox solo instala para siempre complementos firmados por Mozilla. Firmarlo es gratis:
  1. Entra a <https://addons.mozilla.org/developers/> → **Enviar un nuevo complemento** → **En tu propio sitio**.
  2. Sube `texto-plus-1.3.0.xpi`. Si te pide el código fuente, sube el zip de este repositorio:
     `lib/` contiene Tesseract.js 7.0.0 sin modificar, tal como viene en npm.
  3. Descarga el `.xpi` firmado y arrástralo a Firefox.

### Firefox para Android

Firefox para Android instala complementos firmados desde un archivo:

1. Firma el `.xpi` como se explica arriba y pásalo al celular.
2. En Firefox: **Ajustes** → **Acerca de Firefox** → toca 5 veces el logo para activar el menú de depuración.
3. **Ajustes** → **Instalar complemento desde archivo** → elige el `.xpi`.
4. Úsalo desde el menú **⋮** → **Extensiones** → **Texto+: extraer texto**.

Para desarrollar: activa **Depuración remota por USB** en los ajustes de Firefox y usa
`npx web-ext run -t firefox-android --adb-device <dispositivo> --firefox-apk org.mozilla.firefox --source-dir extension`.

## Permisos

| Permiso | Para qué |
|---|---|
| `activeTab` | Fotografiar **solo** la pestaña en la que tocaste el botón, y solo en ese momento |
| `scripting` | Dibujar el selector de área sobre esa pestaña |
| `clipboardWrite` | Copiar el texto leído al portapapeles |
| `offscreen` | (Chrome) Correr el lector en un documento oculto de la extensión |
| `unlimitedStorage` | Guardar los diccionarios de idiomas para usarlos sin internet |
| `contextMenus` | Opción del clic derecho (en PC) |
| `storage` | Recordar si elegiste Texto o Código |

No pide acceso permanente a ninguna página, no lee tu historial y no envía datos a ningún lado.

## Estructura

```
extension/
  manifest.json      MV3 para Chrome y Firefox (service_worker + scripts)
  background.js      captura la pestaña al tocar el botón, abre el selector y lee el recorte
  seleccion.js       selector de área y aviso "Texto copiado" (Shadow DOM, mouse y dedo)
  offscreen.html/js  documento oculto donde corre el lector en Chrome
  imagen.js          limpieza de la imagen (fondo local, manchas, tamaño, renglones)
  ocr.js             motor: detección de alfabeto, idioma y lectura (Tesseract.js)
  idiomas.js         lista de idiomas, alfabeto → idioma, palabras frecuentes
  lib/               Tesseract.js 7.0.0 y su núcleo WebAssembly, incluidos para que funcione sin servidores externos
pruebas/
  chrome.js          prueba de punta a punta en Chromium (Playwright)
  firefox.js         prueba de punta a punta en Firefox (Selenium)
  demo/              página de prueba: video con subtítulos, cartel en alemán y texto en 5 idiomas
```

En Firefox y Firefox Android el lector corre en la página de fondo de la extensión. En Chrome el service worker no tiene DOM,
así que el lector corre en `offscreen.html`.

## Pruebas

```
npm install
npm run prueba:chrome      # Chromium con la extensión cargada
npm run prueba:firefox     # Firefox real como complemento temporal
node pruebas/banco/banco.js 1      # banco de precisión (escala 1, 1.25, 2…)
node pruebas/banco/estres.js       # pruebas para romperlo
node pruebas/banco/leer.js foto.png [codigo]   # leer cualquier imagen con el lector real
```

Cada prueba abre `pruebas/demo`, activa Texto+, recorta ocho zonas y compara el texto leído con el esperado.
Después pega el portapapeles para comprobar que el texto quedó copiado, y revisa que no se abrió ninguna pestaña.
Una zona pasa si coincide en 85 % o más.

| Zona | Chrome | Firefox |
|---|---|---|
| Subtítulo de video (francés) | 94 % | 100 % |
| Párrafo (español) | 100 % | 100 % |
| Cartel en una foto (alemán) | 99 % | 99 % |
| Japonés | 91 % | 95 % |
| Ruso | 100 % | 100 % |
| Verso de canción (español) | 100 % | 100 % |
| Estrofa de canción (español) | 100 % | 93 % |
| Árabe | 100 % | 100 % |
| Texto en el portapapeles | ✓ | ✓ |
| Sin pestañas nuevas | ✓ | ✓ |

En **Firefox para Android** (emulador Pixel, Firefox 161) se probó a mano: el botón aparece en el menú **Extensiones**,
el selector funciona con el dedo, el aviso pasó por *Preparando idioma…* a **Texto copiado**, y al pegar salió el párrafo recortado.

## Armar el paquete

```
npx web-ext lint  --source-dir extension
npx web-ext build --source-dir extension --artifacts-dir dist --filename "texto-plus-{version}.zip" --overwrite-dest
copy dist\texto-plus-1.3.0.zip dist\texto-plus-1.3.0.xpi
```

## Créditos

- OCR: [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0) y [Tesseract OCR](https://github.com/tesseract-ocr/tesseract).
- Licencia: MIT.
