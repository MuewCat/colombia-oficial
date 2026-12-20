// Una pasada completa: lee todas las fuentes, envía lo nuevo a Telegram,
// guarda el estado y genera la web estática en ./dist.
// Es lo que ejecuta GitHub Actions de forma programada.
import { appendFileSync } from 'node:fs';
import { construirFeeds, redesCaidas } from '../src/fuentes.js';
import { cargar } from '../src/almacen.js';
import { ciclo } from '../src/monitor.js';
import { enviarPendientes, telegramActivo } from '../src/telegram.js';
import { construirSitio } from '../src/sitio.js';
import { agrupar } from '../src/agrupar.js';
import { config } from '../src/config.js';

const feeds = construirFeeds();
const almacen = cargar();

await ciclo(feeds, almacen);

// Al canal va un solo mensaje por noticia, aunque salga en varias redes.
const enviables = almacen.pendientes().filter((p) => config.telegram.redes.includes(p.red));
const elegidas = new Set(agrupar(enviables).map((p) => p.id));
for (const p of almacen.pendientes()) if (!elegidas.has(p.id)) p.notificado = true;

const pendientes = almacen.pendientes();
if (telegramActivo()) {
  const enviados = await enviarPendientes(pendientes);
  console.log(`[telegram] ${enviados} enviados, ${almacen.pendientes().length} pendientes para la próxima pasada`);
} else {
  for (const p of pendientes) p.notificado = true;
  if (pendientes.length) console.log('[telegram] Sin TELEGRAM_TOKEN/TELEGRAM_CANAL: no se envía nada.');
}

almacen.guardar();
construirSitio(feeds, almacen);

// Las redes bloquean a veces la máquina que asigna GitHub. Se avisa al workflow
// para que repita la pasada una vez en otra.
const caidas = redesCaidas(feeds, almacen.estado.feeds).map((c) => c.red);
if (caidas.length) console.warn(`[monitor] No se pudo leer: ${caidas.join(', ')}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `reintentar=${caidas.length > 0}\n`);
