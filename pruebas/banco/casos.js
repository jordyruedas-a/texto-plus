// Banco de casos difíciles: cada caso es un bloque HTML que se fotografía y se pasa por el lector.
// tipo 'texto': se compara sin importar saltos de renglón. tipo 'codigo': renglón por renglón con la sangría.
const ES1 = 'La educación no cambia el mundo: cambia a las personas que van a cambiar el mundo.';
const ES2 = 'El viernes 12 de diciembre, a las 18:30, habrá una reunión en la sala principal. Traigan sus apuntes, por favor.';
const EN1 = 'The quick brown fox jumps over the lazy dog while the busy programmer reviews the pull request.';
const EN2 = 'Settings saved. Your changes will apply the next time you open the application.';

const t = (id, css, texto, extra = {}) => ({ id, tipo: 'texto', css, html: texto, esperado: texto, ...extra });

const TEXTO = [
  t('segoe14', 'font:14px "Segoe UI";color:#222;background:#fff;width:520px', ES2),
  t('arial11gris', 'font:11px Arial;color:#666;background:#fff;width:420px', EN1),
  t('times18', 'font:18px "Times New Roman";color:#111;background:#fff;width:560px', ES1),
  t('georgia20i', 'font:italic 20px Georgia;color:#333;background:#fffdf5;width:600px', EN2),
  t('verdana12', 'font:12px Verdana;color:#000;background:#fff;width:480px', ES2),
  t('impact64', 'font:64px Impact;color:#111;background:#fff', 'GRAN BARATA'),
  t('enorme160', 'font:bold 160px Arial;color:#0a0a0a;background:#fff;line-height:1', 'Hola'),
  t('oscuro15', 'font:15px "Segoe UI";color:#e6e6e6;background:#1e1e1e;width:520px', EN1),
  t('boton', 'font:bold 14px "Segoe UI";color:#fff;background:#2563eb;padding:10px 18px;border-radius:8px;display:inline-block', 'Descargar ahora'),
  t('rojoamarillo', 'font:bold 26px Verdana;color:#ffe600;background:#c1121f;padding:8px', '¡Últimos días de envío gratis!'),
  t('bajocontraste', 'font:13px Arial;color:#9a9a9a;background:#f3f3f3;width:460px', EN2),
  t('degradado', 'font:bold 24px "Segoe UI";color:#fff;background:linear-gradient(90deg,#7c3aed,#db2777,#f59e0b);padding:14px;width:560px', 'Aprende a programar desde cero'),
  t('subtitulo', 'font:600 30px Arial;color:#fff;-webkit-text-stroke:0;text-shadow:0 0 3px #000,0 0 3px #000,2px 2px 2px #000;background:url(/demo/cartel.jpg) center/cover;padding:30px 20px 12px;width:700px;text-align:center', '¿Y ahora qué vamos a hacer, hermano?'),
  t('subtitulo_oscuro', 'font:600 28px Arial;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000,2px 2px 2px #000;background:linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,.55)),url(/demo/cartel.jpg) center/cover;padding:30px 20px 12px;width:700px;text-align:center', 'No puedo creer que hayas vuelto.'),
  t('subtitulo_caja', 'font:24px Arial;color:#fff;background:rgba(0,0,0,.75);padding:4px 10px', 'I never said that to anyone.'),
  t('letra16', 'font:16px/1.7 Arial;color:#555;background:#faf7f2;width:420px', 'Camino por la orilla del mar\nbuscando la luz que dejaste al pasar\ny el viento me canta tu nombre otra vez',
    { html: 'Camino por la orilla del mar<br>buscando la luz que dejaste al pasar<br>y el viento me canta tu nombre otra vez' }),
  t('japones', 'font:22px "Yu Gothic";color:#1f2937;background:#faf7f2', '知識は力なり。毎日少しずつ学ぶことが大切です。'),
  t('japones17', 'font:17px/1.55 "Yu Gothic";color:#1f2937;background:#faf7f2;padding:14px', '知識は力なり。毎日少しずつ学ぶことが大切です。'),
  t('chino', 'font:18px "Microsoft YaHei";color:#111;background:#fff', '学而时习之，不亦说乎？'),
  t('coreano', 'font:18px "Malgun Gothic";color:#111;background:#fff', '천 리 길도 한 걸음부터 시작된다.'),
  t('comic22', 'font:22px "Comic Sans MS";color:#1d3557;background:#fff;width:560px', ES1),
  t('mixto', 'font:15px "Segoe UI";color:#222;background:#fff;width:520px', 'Resultados del trimestre\nLas ventas subieron 14% respecto al año anterior.',
    { html: '<div style="font-size:28px;font-weight:700">Resultados del trimestre</div><div>Las ventas subieron 14% respecto al año anterior.</div>' }),
  t('palabra', 'font:16px Arial;color:#000;background:#fff;padding:0', 'Hola', { ajustado: true }),
  t('datos', 'font:14px "Segoe UI";color:#111;background:#fff;width:620px', 'Total: $1,234.56 - ventas@ejemplo.com - https://ejemplo.com/pago?id=8842'),
  t('mayusculas', 'font:600 13px Arial;letter-spacing:3px;text-transform:uppercase;color:#444;background:#fff', 'NUEVA COLECCION OTOÑO INVIERNO'),
  t('diminuto9', 'font:9px Arial;color:#333;background:#fff;width:360px', EN2),
  t('lista', 'font:14px Calibri;color:#111;background:#fff;width:400px', '1. Comprar leche\n2. Pagar la luz\n3. Llamar a mamá',
    { html: '1. Comprar leche<br>2. Pagar la luz<br>3. Llamar a mamá' }),
  t('serif28', 'font:28px Cambria;color:#222;background:#f7f3ea;width:640px', 'Bienaventurados los mansos, porque ellos recibirán la tierra por heredad.'),
  t('negritas', 'font:800 18px "Segoe UI";color:#0f172a;background:#e2e8f0;width:540px', EN1),
  t('cursiva', 'font:22px "Lucida Handwriting";color:#222;background:#fff;width:640px', 'Gracias por todo, nos vemos pronto'),
];

const c = (id, css, codigo) => ({ id, tipo: 'codigo', css: css + ';white-space:pre;padding:12px', html: codigo, esperado: codigo });

const PY = `def promedio(numeros):
    if not numeros:
        return 0
    total = 0
    for n in numeros:
        if n > 0:
            total += n
    return total / len(numeros)`;

const JS = `function saludar(nombre) {
  const hora = new Date().getHours();
  if (hora < 12) {
    return "Buenos días, " + nombre;
  }

  // por la tarde
  return \`Buenas tardes, \${nombre}\`;
}`;

const JSON1 = `{
  "nombre": "Texto+",
  "version": "1.3.0",
  "permisos": ["activeTab", "storage"],
  "opciones": {
    "idioma": "auto",
    "codigo": true
  }
}`;

const JAVA = `public class Main {
    public static void main(String[] args) {
        int[] datos = {3, 1, 4, 1, 5};
        for (int i = 0; i < datos.length; i++) {
            System.out.println(i + ": " + datos[i]);
        }
    }
}`;

const HTML1 = `<ul class="menu">
  <li><a href="/inicio">Inicio</a></li>
  <li><a href="/contacto?id=10">Contacto</a></li>
</ul>`;

const SQL = `SELECT c.nombre, SUM(v.total) AS ventas
FROM clientes c
JOIN ventas v ON v.cliente_id = c.id
WHERE v.fecha >= '2026-01-01'
GROUP BY c.nombre
ORDER BY ventas DESC;`;

const BASH = `#!/bin/bash
for f in *.log; do
    if grep -q "ERROR" "$f"; then
        echo "$f tiene errores" >> reporte.txt
    fi
done`;

const PY2 = `class Pila:
    """Pila simple."""

    def __init__(self):
        self.items = []

    def sacar(self):
        if not self.items:
            raise IndexError("pila vacia")
        return self.items.pop()`;

const VS = 'background:#1e1e1e;color:#d4d4d4';
const CODIGO = [
  c('py_vscode', `font:14px Consolas;${VS}`, PY),
  c('js_claro', 'font:13px "Courier New";background:#fff;color:#000', JS),
  c('json_chico', `font:12px Consolas;${VS}`, JSON1),
  c('java_github', 'font:13px Consolas;background:#f6f8fa;color:#24292f', JAVA),
  c('html_oscuro', 'font:14px "Lucida Console";background:#282c34;color:#abb2bf', HTML1),
  c('sql', 'font:15px Consolas;background:#fff;color:#0b3d91', SQL),
  c('bash', 'font:14px Consolas;background:#0c0c0c;color:#cccccc', BASH),
  c('py_clase', 'font:16px Consolas;background:#fdf6e3;color:#586e75', PY2),
];

// Código con colores de sintaxis (como en un editor real).
const colorear = (s) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/("[^"\n]*"|'[^'\n]*')/g, '<span style="color:#ce9178">$1</span>')
  .replace(/\b(def|return|if|for|in|not|class|raise|function|const|public|static|void|int|new)\b/g, '<span style="color:#569cd6">$1</span>')
  .replace(/\b(\d+)\b/g, '<span style="color:#b5cea8">$1</span>');
CODIGO.push({ ...c('py_colores', `font:14px Consolas;${VS}`, PY2), html: colorear(PY2), crudo: true });
CODIGO.push({ ...c('java_colores', `font:13px Consolas;${VS}`, JAVA), html: colorear(JAVA), crudo: true });

module.exports = { CASOS: [...TEXTO, ...CODIGO] };
