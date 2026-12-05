<p align="center">
  <img src="docs/portada.png" alt="Texto+: copia el texto de videos, imágenes y páginas" width="100%">
</p>

<p align="center">
  <img alt="Versión" src="https://img.shields.io/badge/versión-1.0.0-22d3ee">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-1c1c1f">
  <img alt="Navegadores" src="https://img.shields.io/badge/Chrome%20·%20Edge%20·%20Firefox%20·%20Firefox%20Android-compatible-8b5cf6">
  <img alt="OCR local" src="https://img.shields.io/badge/OCR-Tesseract.js%20(local)-0ea5e9">
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-blue">
</p>

**Texto+** es una extensión para sacar el texto de cualquier cosa que estés viendo en el navegador:
el subtítulo de un video, un cartel en una foto, un meme, una diapositiva, un PDF o una página que no deja copiar.
Arrastras un rectángulo sobre la pantalla y te da el texto listo para copiar.

- Funciona en **Chrome, Edge, Opera, Firefox y Firefox para Android**.
- Lee **más de 45 idiomas** y **detecta solo** en cuál está el texto (español, inglés, francés, alemán, ruso, japonés, chino, coreano, árabe…).
- **Todo se procesa en tu dispositivo.** Las imágenes no se suben a ningún servidor.

## Cómo se usa

1. En la pestaña con el video, imagen o página, toca el botón **Texto+** (o pulsa <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>).
   La pantalla se congela, así que el cuadro del video no se escapa mientras seleccionas.
2. Arrastra sobre el texto, o toca **Toda la pantalla**.
3. Se abre una pestaña con el texto. Puedes **copiarlo**, **guardarlo en .txt**, **unir renglones**
   o elegir otro idioma si la detección se equivocó.

<p align="center">
  <img src="docs/seleccion.png" alt="Seleccionando el subtítulo de un video con Texto+" width="80%"><br>
  <sub>Seleccionando el subtítulo de un video: la imagen se congela al tocar el botón.</sub>
</p>

<table>
  <tr>
    <td align="center"><img src="docs/resultado-video.png" alt="Texto del video en francés" width="420"><br><sub>Subtítulo del video, detectado en francés</sub></td>
    <td align="center"><img src="docs/resultado-japones.png" alt="Texto en japonés" width="420"><br><sub>Texto en japonés, detectado solo</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/abrir-imagen.png" alt="Pegar o abrir una imagen" width="420"><br><sub>Pega una captura (<kbd>Ctrl</kbd>+<kbd>V</kbd>), arrástrala o ábrela</sub></td>
    <td align="center"><img src="docs/android-resultado.png" alt="Texto+ en Firefox para Android" width="230"><br><sub>En Firefox para Android</sub></td>
  </tr>
</table>

## Qué puede leer

| Dónde está el texto | Cómo |
|---|---|
| Página web (aunque no deje seleccionar) | Botón **Texto+** y arrastrar |
| Imagen dentro de una página | Botón **Texto+** y arrastrar |
| Video (YouTube, cursos, clases) | Botón **Texto+** y arrastrar: el cuadro se congela al tocar el botón |
| PDF abierto en el navegador | Botón **Texto+**: se lee la pantalla completa |
| Cualquier otra ventana de la computadora | Toma una captura (<kbd>Win</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>) y pégala en Texto+ con <kbd>Ctrl</kbd>+<kbd>V</kbd> |
| Foto o captura guardada | **Abrir imagen** (en el celular abre la galería) |

Para abrir Texto+ sin capturar nada: clic derecho sobre el botón → **Extraer texto de una imagen o captura…**

### Límites conocidos

- **Videos con DRM** (Netflix, Disney+, Prime Video): el navegador los muestra en negro en cualquier captura, así que no se pueden leer.
- **Videos en Firefox para Android:** Android dibuja el video en una capa aparte que las extensiones no pueden fotografiar
  (probado en Firefox 161). Para leer un video en el celular: pausa, toma una captura de pantalla de Android
  y ábrela con **Abrir imagen**.
- **Páginas del navegador** (ajustes, tienda de extensiones, pestaña nueva): el navegador no deja dibujar encima. Texto+ te lo avisa,
  o lee la pantalla completa si puede.
- La letra a mano y el texto muy chico o borroso salen con errores. Si eso pasa, selecciona un área más ajustada al texto.

## Cómo detecta el idioma

1. **Alfabeto.** Tesseract revisa qué tipo de letras hay: latinas, cirílicas, árabes, japonesas, chinas, coreanas, etc.
   Si el área es un solo renglón (un subtítulo), la imagen se repite y se amplía para que la detección tenga suficientes letras.
2. **Idioma.** Si las letras son latinas, lee primero con español e inglés. Después busca palabras frecuentes y letras típicas
   (ñ, ç, ß, ã…) para decidir si es francés, alemán, portugués, italiano, neerlandés o catalán, y lo vuelve a leer con ese idioma.
3. **Tamaño.** Si las letras salen chicas, como el texto normal de una pantalla, vuelve a leer con la imagen ampliada
   y se queda con la lectura más confiable.

La primera vez que se usa un idioma, el navegador baja su diccionario (1 a 4 MB) desde cdn.jsdelivr.net y lo guarda.
Después funciona sin internet. Las imágenes nunca salen del dispositivo.

## Instalar

### Chrome, Edge, Opera, Brave

1. Descarga `texto-plus-1.0.0.zip` de [Releases](../../releases) y descomprímelo.
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta `extension`, la que contiene `manifest.json`.
4. Opcional: fija el botón con el ícono de rompecabezas 🧩.

### Firefox (PC)

- **Para probar:** `about:debugging` → **Este Firefox** → **Cargar complemento temporal** → elige `texto-plus-1.0.0.xpi`.
  Se quita al cerrar Firefox.
- **Permanente:** Firefox solo instala para siempre complementos firmados por Mozilla. Firmarlo es gratis:
  1. Entra a <https://addons.mozilla.org/developers/> → **Enviar un nuevo complemento** → **En tu propio sitio**.
  2. Sube `texto-plus-1.0.0.xpi`. Si te pide el código fuente, sube el zip de este repositorio:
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
| `storage`, `unlimitedStorage` | Pasar la imagen a la página de resultado y guardar los diccionarios de idiomas |
| `contextMenus` | Opciones del clic derecho (en PC) |

No pide acceso permanente a ninguna página, no lee tu historial y no envía datos a ningún lado.

## Estructura

```
extension/
  manifest.json      MV3 para Chrome y Firefox (service_worker + scripts)
  background.js      captura la pestaña al tocar el botón y abre el selector
  seleccion.js       selector de área (Shadow DOM, funciona con mouse y con dedo)
  resultado.html/css/js   página con la imagen, el texto y los botones
  ocr.js             motor: detección de alfabeto, idioma y lectura (Tesseract.js)
  idiomas.js         lista de idiomas, alfabeto → idioma, palabras frecuentes
  lib/               Tesseract.js 7.0.0 y su núcleo WebAssembly, incluidos para que funcione sin servidores externos
pruebas/
  chrome.js          prueba de punta a punta en Chromium (Playwright)
  firefox.js         prueba de punta a punta en Firefox (Selenium)
  demo/              página de prueba: video con subtítulos, cartel en alemán y texto en 5 idiomas
```

## Pruebas

```
npm install
npm run prueba:chrome      # Chromium con la extensión cargada
npm run prueba:firefox     # Firefox real como complemento temporal
```

Cada prueba abre `pruebas/demo`, activa Texto+, arrastra sobre seis zonas y compara el texto leído con el esperado.
Una zona pasa si coincide en 85 % o más.

| Zona | Chrome | Firefox |
|---|---|---|
| Subtítulo de video (francés) | 94 % | 97 % |
| Párrafo (español) | 100 % | 100 % |
| Cartel en una foto (alemán) | 99 % | 99 % |
| Japonés | 91 % | 95 % |
| Ruso | 100 % | 100 % |
| Árabe | 100 % | 100 % |

En **Firefox para Android** (emulador Pixel, Firefox 161) se probó a mano: el botón aparece en el menú **Extensiones**,
el selector funciona con el dedo, "Toda la pantalla" leyó la página completa, y arrastrar sobre el cartel alemán dio
el texto exacto con 94 % de confianza.

## Armar el paquete

```
npx web-ext lint  --source-dir extension
npx web-ext build --source-dir extension --artifacts-dir dist --filename "texto-plus-{version}.zip" --overwrite-dest
copy dist\texto-plus-1.0.0.zip dist\texto-plus-1.0.0.xpi
```

`web-ext lint` da 0 errores. Los avisos que muestra son de la librería Tesseract.js, que va sin modificar,
y del `service_worker`, que Firefox ignora porque usa `scripts`.

## Créditos

- OCR: [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0) y [Tesseract OCR](https://github.com/tesseract-ocr/tesseract).
- Licencia: MIT.
