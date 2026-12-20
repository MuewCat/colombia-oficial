// Oracle Sites (Ministerio de Defensa): la página de noticias pide su listado
// a una API pública de lectura. Se hace la misma consulta que hace la página.
import { stripHtml } from './feed.js';
import { fetchJson } from './http.js';
import { tituloUtil } from './limpieza.js';

const limpio = (s) => stripHtml(s || '').replace(/\s+/g, ' ').trim();

export function deOracle(it, articulo) {
  const f = it.fields || {};
  const text = limpio(f.contenido_noticia).slice(0, 1500);
  const title = tituloUtil(limpio(f.titulo_noticia), text);
  const fecha = f.fecha_noticia?.value;
  if (!title || !it.slug || !fecha) return null;
  const url = articulo + encodeURIComponent(it.slug);
  return { guid: it.id, title, text, url, image: null, published: new Date(fecha).toISOString() };
}

export async function leerOracle(feed) {
  const q = encodeURIComponent('((type eq "Noticia") and (language eq "es-CO" or translatable eq "false"))');
  const r = await fetchJson(`${feed.url}/items?fields=ALL&orderBy=fields.fecha_noticia%3Adesc&limit=24&q=${q}&siteId=${feed.sitio}`);
  const items = (r.items || []).map((it) => deOracle(it, feed.articulo)).filter(Boolean);
  if (!items.length) throw new Error('No se encontraron noticias en la lista');
  return items;
}
