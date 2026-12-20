// Muchas entidades usan SharePoint y arman su sección de noticias con
// JavaScript. Su API pública de lectura entrega las mismas páginas, sin cuenta.
import { stripHtml } from './feed.js';
import { fetchJson } from './http.js';
import { tituloUtil } from './limpieza.js';

const limpio = (s) => stripHtml(String(s || '').replace(/[\u200b\ufeff]/g, '')).trim();
const diaBogota = (iso) => new Date(Date.parse(iso) - 5 * 3600_000).toISOString().slice(0, 10);

/** Convierte un elemento de la lista en una publicación, o null si no es una noticia. */
export function deSharepoint(it, origen, { sinFecha = false, ahora = Date.now() } = {}) {
  const dia = it.FechaNoticia || it.ArticleStartDate || (sinFecha && it.PublishingPageContent ? it.Created : null);
  const html = String(it.PublishingPageContent || '');
  const text = limpio(it.Lead || it.Resumen || it.DescriptionOG || html).slice(0, 1500);
  const title = tituloUtil(limpio(it.Title).replace(/\s+/g, ' '), text);
  if (!title || !it.FileRef || !dia || (it.Estado && !/public/i.test(it.Estado))) return null;
  // La fecha de la noticia suele venir sin hora; la de creación sí la trae.
  const iso = it.Created && diaBogota(it.Created) === diaBogota(dia) ? it.Created : dia;
  const t = Date.parse(iso);
  if (Number.isNaN(t) || t > ahora + 86400_000) return null;
  const img = [it.ogImage0, it.MetaImagen, html.match(/<img[^>]+src=["']([^"']+)/i)?.[1]].find((x) => x && !String(x).startsWith('data:'));
  const absoluta = (u) => new URL(String(u).replaceAll('&amp;', '&').replaceAll('&#58;', ':'), origen).href;
  return {
    guid: absoluta(it.FileRef),
    title,
    text,
    url: absoluta(it.FileRef),
    image: img ? absoluta(img) : null,
    published: new Date(Math.min(t, ahora)).toISOString(),
  };
}

async function pedir(feed, anio) {
  const sitio = feed.url.replace('{año}', anio);
  const lista = encodeURIComponent(feed.lista);
  const r = await fetchJson(`${sitio}/_api/web/lists/getbytitle('${lista}')/items?$select=*,FileRef&$orderby=Id%20desc&$top=20`, {
    headers: { Accept: 'application/json;odata=nometadata' },
  });
  return (r.value || []).map((it) => deSharepoint(it, sitio, { sinFecha: feed.sinFecha })).filter(Boolean);
}

export async function leerSharepoint(feed) {
  const anio = new Date().getFullYear();
  let items = [];
  try {
    items = await pedir(feed, anio);
  } catch (e) {
    if (!feed.url.includes('{año}')) throw e;
  }
  // En enero el sitio del año nuevo puede no existir o estar vacío.
  if (!items.length && feed.url.includes('{año}')) items = await pedir(feed, anio - 1);
  if (!items.length) throw new Error('No se encontraron noticias en la lista');
  return items;
}
