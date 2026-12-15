// Idiomas de Tesseract y cómo se elige el idioma automáticamente.
// 1) La detección de alfabeto (OSD) dice si es latino, cirílico, japonés, árabe…
// 2) Si es latino se lee con español+inglés y luego se mira qué palabras comunes aparecen
//    para releer con el idioma exacto (francés, alemán, portugués, italiano…).

const IDIOMAS = [
  ['spa', 'Español'], ['eng', 'Inglés'], ['por', 'Portugués'], ['fra', 'Francés'], ['deu', 'Alemán'],
  ['ita', 'Italiano'], ['nld', 'Neerlandés'], ['cat', 'Catalán'], ['pol', 'Polaco'], ['ces', 'Checo'],
  ['ron', 'Rumano'], ['hun', 'Húngaro'], ['swe', 'Sueco'], ['nor', 'Noruego'], ['dan', 'Danés'],
  ['fin', 'Finés'], ['tur', 'Turco'], ['vie', 'Vietnamita'], ['ind', 'Indonesio'], ['tgl', 'Tagalo'],
  ['lat', 'Latín'], ['rus', 'Ruso'], ['ukr', 'Ucraniano'], ['bul', 'Búlgaro'], ['srp', 'Serbio'],
  ['ell', 'Griego'], ['heb', 'Hebreo'], ['ara', 'Árabe'], ['fas', 'Persa'], ['urd', 'Urdu'],
  ['hin', 'Hindi'], ['ben', 'Bengalí'], ['tam', 'Tamil'], ['tel', 'Telugu'], ['tha', 'Tailandés'],
  ['jpn', 'Japonés'], ['jpn_vert', 'Japonés (vertical)'], ['chi_sim', 'Chino simplificado'],
  ['chi_tra', 'Chino tradicional'], ['chi_tra_vert', 'Chino tradicional (vertical)'], ['kor', 'Coreano'],
  ['kat', 'Georgiano'], ['hye', 'Armenio'], ['amh', 'Amárico'], ['khm', 'Jemer'],
];

const NOMBRE = Object.fromEntries(IDIOMAS);

// Alfabeto que devuelve la detección (OSD) → idioma de Tesseract.
const POR_ALFABETO = {
  Latin: 'spa+eng', Cyrillic: 'rus', Greek: 'ell', Arabic: 'ara', Hebrew: 'heb',
  Devanagari: 'hin', Bengali: 'ben', Tamil: 'tam', Telugu: 'tel', Kannada: 'kan', Malayalam: 'mal',
  Gujarati: 'guj', Gurmukhi: 'pan', Thai: 'tha', Lao: 'lao', Khmer: 'khm', Myanmar: 'mya',
  Japanese: 'jpn', Katakana: 'jpn', Hiragana: 'jpn', Han: 'chi_sim', Hangul: 'kor', Korean: 'kor', Georgian: 'kat', Armenian: 'hye',
  Ethiopic: 'amh', Sinhala: 'sin', Tibetan: 'bod', Syriac: 'syr',
};

// Palabras muy frecuentes y casi exclusivas de cada idioma (para distinguir idiomas latinos).
const PALABRAS = {
  spa: 'el la los las del que y en un una por con para es se no lo como más pero sus al ya está este esta son entre cuando muy sin sobre también hasta hay donde desde todo nos ella yo eso qué él ni porque fue ser hace tiene',
  eng: 'the and of to is in it you that he was for on are with as his they be at have this from or had by not but what all were we when your can there an which she do how their if will would about out them these so some her him into has more could my than been who its now did get may',
  por: 'não que o os do da em um uma para é com dos das ao ele seu sua mas foi há já está eu também só pelo pela até isso ela entre era depois sem mesmo aos ter seus quem nas esse eles estão você muito como mais',
  fra: 'le les de des et est un une du en que qui dans pour pas sur au avec ce il elle ne se plus par vous nous je sont mais ou être où ça cet cette aux leur été très comme tout fait',
  deu: 'der die das und ist nicht ein eine zu den mit von sich des auf für im dem auch es werden aus er hat dass sie nach wird bei einer um am sind noch wie einem über einen so zum war haben nur oder aber vor zur bis mehr durch man ich du wir ihr',
  ita: 'il di che è e la un per non una sono mi ho lo ma ti le ha si con cosa da io se come questo qui gli bene del della al nel anche ancora perché sei molto ci sono nella degli alla',
  nld: 'de het een en van in is dat op te zijn met voor niet aan er ook als bij maar om dan nog wel door naar uit over ze hij wat wordt',
  cat: 'el la els les de del que i en un una per amb és no al com però més seu sobre ja aquest aquesta són fins molt també',
};
const CONJUNTOS = Object.fromEntries(Object.entries(PALABRAS).map(([k, v]) => [k, new Set(v.split(' '))]));

// Devuelve el idioma latino más probable del texto, o null si no hay suficiente evidencia.
function idiomaLatino(texto) {
  const palabras = texto.toLowerCase().match(/[\p{L}']+/gu) || [];
  if (palabras.length < 3) return null;
  const puntos = {};
  for (const [idioma, set] of Object.entries(CONJUNTOS)) {
    puntos[idioma] = palabras.reduce((n, p) => n + (set.has(p) ? 1 : 0), 0);
  }
  // Letras que delatan al idioma.
  const pistas = { spa: /[ñ¿¡]/, por: /[ãõ]|ção|ções/, deu: /[ßäöü]/, fra: /[êâîôûœ]|ç[aou]/, ita: /\b\w+[àèìòù]\b/ };
  for (const [idioma, re] of Object.entries(pistas)) if (re.test(texto.toLowerCase())) puntos[idioma] += 2;
  const orden = Object.entries(puntos).sort((a, b) => b[1] - a[1]);
  const [primero, segundo] = orden;
  if (primero[1] < 2 || primero[1] < segundo[1] * 1.3) return null;
  return primero[0];
}

function nombreIdioma(codigo) {
  return codigo.split('+').map((c) => NOMBRE[c] || c).join(' + ');
}
