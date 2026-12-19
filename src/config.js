import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const env = (k, d = '') => (process.env[k] ?? d).trim();
const num = (k, d) => Number(env(k, String(d))) || d;

const rsshub = env('RSSHUB_URL').replace(/\/+$/, '');
function puente(clave, ruta) {
  const propio = env(clave);
  if (propio.toLowerCase() === 'no') return '';
  return propio || (rsshub && ruta ? rsshub + ruta : '');
}

export const config = {
  // Carpeta del estado (en GitHub Actions se sincroniza con la rama `datos`)
  datos: env('DATOS', 'datos'),
  // Carpeta donde se genera la web estática
  salida: env('SALIDA', 'dist'),
  puerto: num('PUERTO', 3000),
  concurrencia: num('CONCURRENCIA', 6),
  // No se notifica nada publicado hace más de estas horas (evita avalanchas
  // cuando un feed reordena o republica contenido viejo).
  maxAntiguedadH: num('MAX_ANTIGUEDAD_H', 24),

  telegram: {
    token: env('TELEGRAM_TOKEN'),
    canal: env('TELEGRAM_CANAL'),
    // Redes que se envían al canal. Facebook y TikTok suelen repetir lo de X.
    redes: (env('TELEGRAM_REDES') || 'web,youtube,x').split(',').map((r) => r.trim()),
  },

  // X cobra ~0,005 USD por post leído: 15.000 posts/mes ≈ 75 USD como máximo.
  x: { bearer: env('X_BEARER_TOKEN'), limiteMensual: num('X_LIMITE_MENSUAL', 15000) },

  // RSSHub convierte las redes sociales en RSS. Con RSSHUB_URL se activan las
  // redes que funcionan sin cuenta ni contraseña: X, Facebook y TikTok.
  rsshub,
  // Cada cuánto se consulta una misma cuenta, para no saturar a las redes.
  puenteCadaMin: num('PUENTE_CADA_MIN', 50),

  // Plantillas por red. Se pueden cambiar o añadir con PUENTE_<RED>;
  // PUENTE_<RED>=no desactiva esa red.
  puentes: {
    x: puente('PUENTE_X', '/twitter/user/{usuario}/includeRts=0'),
    facebook: puente('PUENTE_FACEBOOK', '/facebook/page/{usuario}'),
    tiktok: puente('PUENTE_TIKTOK', '/tiktok/user/@{usuario}'),
  },
};
