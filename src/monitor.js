import { config } from './config.js';
import { fetchText, pool } from './http.js';
import { leerFeed } from './lectores.js';
import { idDe } from './almacen.js';
import { preparar } from './limpieza.js';
import { rutaPermitida } from './fuentes.js';

const usaRsshub = (f) => Boolean(config.rsshub) && f.puente && f.url.startsWith(config.rsshub);

async function rsshubDisponible() {
  try {
    await fetchText(`${config.rsshub}/healthz`, { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * ¿Toca consultar este feed ahora? Las redes sociales se espacian, y las
 * fuentes que fallan seguido se reintentan cada vez menos: máximo 12 h, o 1 h
 * en las redes, donde los bloqueos suelen ser pasajeros.
 */
export function tocaLeer(feed, st, ahora = Date.now()) {
  if (!st?.ultimoIntento) return true;
  const base = feed.puente && !st.errores ? config.puenteCadaMin : 0;
  const castigo = st.errores > 3 ? Math.min(30 * 2 ** (st.errores - 4), feed.puente ? 60 : 720) : 0;
  return ahora - Date.parse(st.ultimoIntento) >= Math.max(base, castigo) * 60_000;
}

/** Consulta todos los feeds una vez y guarda lo nuevo en el almacén. */
export async function ciclo(todos, almacen) {
  const t0 = Date.now();
  let feeds = todos.filter((f) => tocaLeer(f, almacen.feed(f.clave)));
  // Si RSSHub no arrancó, el resto de fuentes se lee igual.
  if (feeds.some(usaRsshub) && !(await rsshubDisponible())) {
    console.warn('[monitor] RSSHub no responde: esta pasada va sin redes sociales.');
    feeds = feeds.filter((f) => !usaRsshub(f));
  }
  const limite = Date.now() - config.maxAntiguedadH * 3600_000;

  const leer = async (feed) => {
    let items;
    // Se calcula antes de leer: el lector puede crear la entrada del feed.
    const primeraVez = !almacen.feed(feed.clave)?.ultimoOk;
    almacen.estadoDe(feed.clave).ultimoIntento = new Date().toISOString();
    try {
      items = await leerFeed(feed, { feedEstado: almacen.estadoDe(feed.clave), global: almacen.estado });
    } catch (e) {
      almacen.feedError(feed.clave, e.cause?.code || e.message);
      return { ok: false };
    }
    // La primera lectura de un feed solo "siembra": se guarda el historial
    // sin notificarlo, y desde ahí únicamente se avisa lo nuevo.
    const nuevos = almacen.registrarVistos(feed.clave, items.map((i) => i.guid));
    const ahora = new Date().toISOString();
    let notificables = 0;
    let sembradas = 0;
    let omitidas = 0;

    for (const it of items) {
      if (!nuevos.has(it.guid)) continue;
      const viejo = it.published && Date.parse(it.published) < limite;
      const limpia = rutaPermitida(feed.entidad, feed.red, it.url) && preparar(feed.red, { titulo: it.title, texto: it.text });
      if (!limpia) {
        omitidas++;
        continue;
      }
      const silencioso = primeraVez || viejo || limpia.tipo !== 'noticia';
      const agregado = almacen.agregar({
        // Una noticia puede estar en dos listados de la misma entidad.
        id: idDe(feed.tipo === 'pagina' ? feed.entidad : feed.clave, it.guid),
        entidad: feed.entidad,
        red: feed.red,
        ...limpia,
        url: it.url || '',
        imagen: it.image || null,
        fecha: it.published || ahora,
        detectado: ahora,
        notificado: silencioso,
      });
      if (agregado) silencioso ? sembradas++ : notificables++;
    }
    almacen.feedOk(feed.clave);
    return { ok: true, notificables, sembradas, omitidas };
  };

  const res = (
    await Promise.all([
      pool(feeds.filter((f) => !f.puente), config.concurrencia, leer),
      pool(feeds.filter((f) => f.puente), 4, leer),
    ])
  ).flat();

  const ok = res.filter((r) => r.ok);
  const resumen = {
    feeds: feeds.length,
    ok: ok.length,
    errores: res.length - ok.length,
    nuevas: ok.reduce((s, r) => s + r.notificables, 0),
    sembradas: ok.reduce((s, r) => s + r.sembradas, 0),
    omitidas: ok.reduce((s, r) => s + r.omitidas, 0),
    segundos: ((Date.now() - t0) / 1000).toFixed(1),
  };
  console.log(
    `[monitor] ${resumen.feeds} feeds en ${resumen.segundos}s: ${resumen.ok} ok, ${resumen.errores} con error, ` +
      `${resumen.nuevas} nuevas, ${resumen.sembradas} guardadas sin notificar, ${resumen.omitidas} trámites y banners omitidos`
  );
  return resumen;
}
