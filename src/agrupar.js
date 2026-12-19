// Las entidades repiten el mismo mensaje en varias redes. Se deja una sola
// publicación, con enlaces a las demás en `tambien`.
const VENTANA_MS = 3 * 86400_000;
const PRIORIDAD = ['web', 'youtube', 'x', 'facebook', 'telegram', 'tiktok'];

const huella = (p) =>
  `${p.titulo} ${p.texto}`
    .replace(/https?:\/\/\S+/g, '')
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase()
    .slice(0, 60);

export function agrupar(publicaciones) {
  const grupos = new Map();
  const salida = [];
  for (const p of publicaciones) {
    const h = huella(p);
    const clave = `${p.entidad}:${h}`;
    const g = h.length >= 25 ? grupos.get(clave) : null;
    if (g && Math.abs(Date.parse(g[0].fecha) - Date.parse(p.fecha)) <= VENTANA_MS) {
      g.push(p);
      continue;
    }
    const nuevo = [p];
    grupos.set(clave, nuevo);
    salida.push(nuevo);
  }
  return salida.map((g) => {
    const orden = [...g].sort((a, b) => PRIORIDAD.indexOf(a.red) - PRIORIDAD.indexOf(b.red));
    const [principal, ...resto] = orden;
    const vistas = new Set([principal.red]);
    const tambien = resto.filter((p) => !vistas.has(p.red) && vistas.add(p.red)).map((p) => ({ red: p.red, url: p.url }));
    const imagen = principal.imagen || resto.find((p) => p.imagen)?.imagen || null;
    return tambien.length ? { ...principal, imagen, tambien } : { ...principal, imagen };
  });
}
