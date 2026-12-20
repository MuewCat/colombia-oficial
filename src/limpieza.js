// Convierte lo que publican los sitios en algo legible y decide qué es noticia.
//
// Muchos portales .gov.co exponen en su RSS todo lo que suben al gestor de
// contenidos: noticias, pero también PDF internos, banners y notificaciones
// dirigidas a personas concretas con nombre y apellido.

const DIA = '(?:Lun|Mar|Mi[eé]|Jue|Vie|S[áa]b|Dom|Mon|Tue|Wed|Thu|Fri|Sat|Sun)';
const FECHA_DRUPAL = new RegExp(`^${DIA}[a-zé]*,? \\d\\d/\\d\\d/\\d{4} - \\d\\d:\\d\\d$`, 'i');
// Autor interno + fecha que Drupal inserta debajo del título.
const FIRMA_DRUPAL = new RegExp(`(?:^|\\n)[^\\n]{2,60}\\n\\s*${DIA}[a-zé]*,? \\d\\d/\\d\\d/\\d{4} - \\d\\d:\\d\\d(?=\\n|$)`, 'i');

// Trámites con datos de particulares: no se publican ni se guardan.
const PERSONAL_TITULO =
  /^notificaci[oó]n(es)?\b|\bpor aviso\b|^citaci[oó]n|\bedicto\b|\bPQRS?D?\b|^radicado\b|^respuestas? .*\b(agradecimiento|petici[oó]n|radicado|queja|solicitud|derecho)|^comunicaci[oó]n oficial\b|^an[oó]nim[ao]|\bencargos\b|desfijaci[oó]n/i;
const PERSONAL_TEXTO = /\n\s*fecha (de )?(des)?fijaci[oó]n|\bnotificaci[oó]n por aviso\b|respuesta a radicado|se[ñn]or(es)?\.?\s*\n\s*an[oó]nim/i;
// Piezas de la portada (banners, accesos directos).
const BANNER = /\n\s*Banner Imagen\s*(\n|$)|\n\s*Activado\s*\n\s*Orden\s*\n|\n\s*Home Zo/i;

const DOCUMENTO_TITULO = /^resoluci[oó]n (no|nro|n[°º])|^proposici[oó]n no|^\d{2,5}\s*[_-]|_{2,}|\.(pdf|docx?|xlsx?)$/i;
const DOCUMENTO_TEXTO = /\n\s*Descargable\s*\n|\n\s*(Archivo|Documento)\s*\n|No\. de Proyecto\n|\n\s*Clasificaci[oó]n boletines/i;
const COMUNICADO_IDEAM = /^\d+_CE_/i;

/** 'noticia', 'documento' o null (no se debe publicar). */
export function clasificar(red, titulo = '', texto = '') {
  if (red !== 'web') return 'noticia';
  if (PERSONAL_TITULO.test(titulo.trim()) || PERSONAL_TEXTO.test(texto) || BANNER.test(texto)) return null;
  if (COMUNICADO_IDEAM.test(titulo)) return 'noticia';
  if (DOCUMENTO_TITULO.test(titulo) || DOCUMENTO_TEXTO.test(texto)) return 'documento';
  return 'noticia';
}

export function limpiarTitulo(titulo = '', texto = '') {
  const t = titulo.replace(/\s+/g, ' ').trim();
  // Boletines del IDEAM: "353_BCH_DICIEMBRE_19_2026_1800" + "Boletín de ... (BCH)".
  const b = t.match(/^\d+_([A-Z]+)_([A-ZÁÉÍÓÚ]+)_(\d{1,2})_\d{4}(?:_(\d\d)(\d\d))?/i);
  const nombre = b && texto.match(new RegExp(`([^\\n]+?)\\s*\\(${b[1]}\\)`))?.[1].trim();
  if (nombre) return `${nombre}: ${Number(b[3])} de ${b[2].toLowerCase()}${b[4] ? `, ${b[4]}:${b[5]}` : ''}`;
  return t.replace(/^\d+_[A-Z]{2,4}_\s*/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
}

const RUIDO = new RegExp(
  '^(?:INICIO|NOTICIAS|VIDEOS|PUBLICACIONES|REDES|EVENTOS|Hamburger Toggle Menu|Foto:.*|Archivo|Documento|Texto|' +
    'Subt[ií]tulo|Contenido|Unidad|Secci[oó]n|Ubicaci[oó]n|Resumen|Boletines|Que deseas publicar\\?|Ver (?:Documento|Pdf)|' +
    'Clasificaci[oó]n(?: boletines)?|Fecha(?: de)?(?: generaci[oó]n| publicaci[oó]n| radicaci[oó]n)?|Comunicados Especiales \\(CE\\)|' +
    'Estado|No\\. de Proyecto|C[áa]mara|Senado|Autor|Origen|Legislatura|Tipo|Objeto de proyecto|Observaciones|' +
    '\\(?[\\d.,]+ ?[KM]B\\)?|\\S+\\.pdf(?: ?[\\d.,]+ ?[KM]B)?|\\w+, \\d{4})$',
  'i'
);
const comparable = (s) => s.normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

export function limpiarTexto(texto = '', titulo = '') {
  const t = comparable(titulo);
  return texto
    .replace(FIRMA_DRUPAL, '\n')
    .replace(/The post [\s\S]* appeared first on [^\n]*/i, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !RUIDO.test(l) && !FECHA_DRUPAL.test(l) && comparable(l) !== t)
    .join('\n')
    .trim();
}

/** "Comunicado de prensa No. 150" no dice nada: se usa el comienzo del texto. */
export function tituloUtil(titulo, texto = '') {
  if (!/^(comunicado|bolet[ií]n)( de prensa| oficial| a la opini[oó]n p[uú]blica)?[ .]*((no|n[°º])?[ .]*\d+)?[ .]*$/i.test(titulo)) return titulo;
  const cuerpo = texto.replace(/^[^\d]{3,40}\d{1,2} de \p{L}+ de 20\d\d[^.]{0,30}\.\s*/u, '').trim();
  return cuerpo.length > 40 ? partirPost(cuerpo).titulo : titulo;
}

/** Las redes no tienen título: se usa la primera frase y el resto queda como texto. */
export function partirPost(texto = '', max = 150) {
  const t = texto.trim();
  const linea = t.split('\n')[0].trim();
  if (linea.length <= max) return { titulo: linea, texto: t.slice(linea.length).trim() };
  const frase = linea.match(new RegExp(`^.{30,${max}}?[.!?…](?=\\s)`, 'u'))?.[0];
  if (frase) return { titulo: frase, texto: t.slice(frase.length).trim() };
  const corte = linea.slice(0, max).replace(/\s+\S*$/, '');
  return { titulo: `${corte}…`, texto: `…${t.slice(corte.length).trim()}` };
}

/** Devuelve la publicación lista para mostrar, o null si no debe publicarse. */
export function preparar(red, { titulo = '', texto = '' }) {
  const tipo = clasificar(red, titulo, texto);
  if (!tipo) return null;
  if (red === 'web' || red === 'youtube') {
    const limpio = limpiarTitulo(titulo, texto);
    return { tipo, titulo: limpio, texto: limpiarTexto(texto, titulo).slice(0, 500) };
  }
  const p = partirPost(texto || titulo);
  return { tipo, titulo: p.titulo, texto: p.texto.slice(0, 500) };
}
