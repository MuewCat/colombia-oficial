// Lee las noticias de páginas oficiales que no ofrecen RSS: toma los enlaces de
// su listado y abre cada artículo nuevo para sacar título, fecha y resumen.
import { parse } from 'node-html-parser';
import { stripHtml } from './feed.js';
import { fetchText } from './http.js';
import { partirPost } from './limpieza.js';

const MAX_POR_PASADA = 10;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MES = '(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\\.?';
const FECHAS = [
  [new RegExp(`\\b(\\d{1,2})(?: de)?[ /-]+${MES}(?:,? del?|,)?[ /-]+(20\\d\\d)\\b`, 'i'), (m) => [m[3], m[2], m[1]]],
  [new RegExp(`\\b${MES} (\\d{1,2}),? (?:de )?(20\\d\\d)\\b`, 'i'), (m) => [m[3], m[1], m[2]]],
  [/\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)\b/, (m) => [m[3], m[2], m[1]]],
  [/\b(20\d\d)-(\d\d)-(\d\d)\b/, (m) => [m[1], m[2], m[3]]],
];
const limpio = (s) => stripHtml(s || '').replace(/\s+/g, ' ').trim();
const comparable = (s) => limpio(s).normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** Primera fecha escrita en un texto, en ISO. Sin hora: mediodía en Colombia, nunca en el futuro. */
export function fechaEnTexto(texto, ahora = Date.now()) {
  let mejor = null;
  for (const [re, partes] of FECHAS) {
    const m = texto.match(re);
    if (!m || (mejor && mejor.i <= m.index)) continue;
    const [a, mesTxt, d] = partes(m);
    const mes = /^\d/.test(mesTxt) ? Number(mesTxt) : MESES.indexOf(mesTxt.toLowerCase().slice(0, 3).replace('set', 'sep')) + 1;
    if (mes < 1 || mes > 12 || d < 1 || d > 31) continue;
    const t = Date.parse(`${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}T12:00:00-05:00`);
    if (Number.isNaN(t) || t > ahora + 86400_000 || t < ahora - 3 * 365 * 86400_000) continue;
    mejor = { i: m.index, iso: new Date(Math.min(t, ahora)).toISOString() };
  }
  return mejor?.iso || null;
}

/** Enlaces del listado que cumplen el patrón, sin repetir y con su texto más largo. */
export function enlacesDe(html, base, patron, zona = '') {
  const re = new RegExp(patron, 'i');
  const porUrl = new Map();
  for (const a of parse(html).querySelectorAll(`${zona} a[href]`.trim())) {
    let u;
    try {
      u = new URL(a.getAttribute('href').replaceAll('&amp;', '&').trim(), base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, '') !== new URL(base).hostname.replace(/^www\./, '') || !re.test(u.pathname)) continue;
    u.search = u.hash = '';
    const texto = limpio(a.innerHTML) || limpio(a.getAttribute('title'));
    if (texto.length >= (porUrl.get(u.href)?.length || 0)) porUrl.set(u.href, texto);
  }
  return [...porUrl].map(([url, texto]) => ({ url, texto }));
}

export function leerArticulo(html, enlace, ahora = Date.now()) {
  const doc = parse(html);
  const meta = (...ns) => {
    for (const n of ns) {
      const v = doc.querySelector(`meta[property="${n}"]`)?.getAttribute('content') || doc.querySelector(`meta[name="${n}"]`)?.getAttribute('content');
      if (v?.trim()) return limpio(v);
    }
    return '';
  };
  const delEnlace = comparable(enlace.texto);
  const ruta = comparable(decodeURI(new URL(enlace.url).pathname));
  const candidatos = [...doc.querySelectorAll('h1,h2,h3').map((h) => limpio(h.innerHTML)), meta('og:title'), limpio(doc.querySelector('title')?.innerHTML).split(/ [|–-] /)[0]].filter((t) => t.length >= 28 && !t.endsWith(':'));
  let title =
    candidatos.find((t) => ruta.includes(comparable(t).slice(0, 25))) ||
    candidatos.find((t) => delEnlace.includes(comparable(t))) ||
    (enlace.texto.length >= 25 ? partirPost(enlace.texto, 200).titulo : candidatos[0] || enlace.texto);

  title = title.replace(new RegExp(`^\\d{1,2} (?:de )?${MES} (?:de )?20\\d\\d `, 'i'), '');

  for (const n of doc.querySelectorAll('script,style,nav,header,footer')) n.remove();
  const cuerpo = limpio(doc.innerHTML.replace(/></g, '> <'));
  const i = Math.max(0, cuerpo.indexOf(title.slice(0, 40)));
  const parrafo = doc.querySelectorAll('p').map((p) => limpio(p.innerHTML)).find((p) => p.length > 90 && !/cookies|datos personales|horario de atenci|encuentre de manera/i.test(p));
  // "COMUNICADO DE PRENSA" no dice nada: mejor el comienzo del texto.
  if (/^(comunicado|bolet[ií]n)( de prensa| oficial| a la opini[oó]n p[uú]blica)?[ .\d]*$/i.test(title) && parrafo) title = partirPost(parrafo.replace(/^[^\d]{3,40}\d{1,2} de \p{L}+ de 20\d\d[^.]{0,30}\.\s*/u, '')).titulo;
  // Los comunicados empiezan con "Bogotá, 4 de diciembre de 2026": es la fecha más fiable.
  const encabezado = cuerpo.match(/Bogot[áa][^\d\n]{0,25}\d[^.;@()]{5,30}/)?.[0] || '';
  const iso = meta('article:published_time', 'datePublished', 'DC.date') || html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1];
  const t = Date.parse(iso || '');
  const published =
    t && t <= ahora + 3600_000 ? new Date(t).toISOString() : fechaEnTexto(enlace.texto.slice(0, 24), ahora) || fechaEnTexto((parrafo || '').slice(0, 90), ahora) || fechaEnTexto(encabezado, ahora) || fechaEnTexto(cuerpo.slice(Math.max(0, i - 200), i + 900), ahora);

  const image = meta('og:image');
  return {
    guid: enlace.url,
    title,
    text: (parrafo || meta('og:description', 'description')).slice(0, 1500),
    url: enlace.url,
    image: /^https?:/.test(image) && !/logo|escudo|favicon/i.test(image) ? image : null,
    published,
  };
}

export async function leerPagina(feed, { feedEstado }) {
  const { text, url } = await fetchText(feed.url);
  const enlaces = enlacesDe(text, url, feed.enlaces, feed.zona);
  if (!enlaces.length) throw new Error('No se encontraron noticias en la página');
  const primeraVez = !feedEstado.ultimoOk;
  const vistos = new Set(feedEstado.guids);
  const nuevos = enlaces.filter((e) => !vistos.has(e.url));
  // Al estrenar la fuente, lo que no se alcance a abrir ya no es novedad.
  if (primeraVez) feedEstado.guids = [...(feedEstado.guids || []), ...nuevos.slice(MAX_POR_PASADA).map((e) => e.url)];
  const items = [];
  for (const e of nuevos.slice(0, MAX_POR_PASADA)) {
    try {
      const a = leerArticulo((await fetchText(e.url, { timeout: 15000 })).text, e);
      // Sin fecha no se sabe si es vieja: al estrenar la fuente se descarta.
      if (a.published || !primeraVez) items.push(a);
      else feedEstado.guids.push(e.url);
    } catch {
      // Se reintenta en la próxima pasada.
    }
  }
  return items;
}
