// Temas para encontrar rápido lo que afecta a una persona. Para ajustar un
// tema basta con agregar o quitar palabras (sin tildes y en minúscula).
const TEMAS = [
  ['alertas', 'Alertas y clima', 'alerta|emergencia|incendio|inundacion|lluvias|sismo|deslizamiento|evacuacion|pronostico|temporada seca|deficit hidrico|cierre vial|via cerrada'],
  ['subsidios', 'Subsidios y ayudas', 'subsidio|renta ciudadana|colombia mayor|devolucion del iva|beneficiari|indemnizacion|transferencia monetaria|jovenes en accion|adulto mayor'],
  ['empleo', 'Empleo y convocatorias', 'empleo|convocatoria|vacante|salario|concurso de meritos|inscripciones|contratacion laboral|pension|reforma laboral'],
  ['educacion', 'Educación', 'educacion|icetex|becas?\\b|matricula|universidad|colegio|estudiantes|icfes|docente'],
  ['salud', 'Salud', 'salud\\b|vacuna|hospital|medicamento|eps\\b|dengue|fiebre amarilla|sarampion'],
  ['economia', 'Economía e impuestos', 'impuesto|dian\\b|inflacion|tasa de interes|presupuesto|declaracion de renta|reforma tributaria|ley de rescate fiscal|leyderescatefiscal|arancel|pib\\b|regalias'],
  ['leyes', 'Leyes y decretos', 'decreto|proyecto de ley|resolucion|sentencia|plenaria|primer debate|segundo debate|sancion presidencial|articulado'],
  ['seguridad', 'Seguridad', 'captura|capturad|secuestr|operativo|narcotrafico|cocaina|homicidio|extorsion|incaut|disidencias|clan del golfo'],
].map(([id, nombre, palabras]) => ({ id, nombre, re: new RegExp(`(?:^|[^a-z0-9])(?:${palabras})`) }));

export const temas = TEMAS.map(({ id, nombre }) => ({ id, nombre }));

const normalizar = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function temasDe({ titulo = '', texto = '' }) {
  const t = normalizar(`${titulo}\n${texto}`);
  return TEMAS.filter((x) => x.re.test(t)).map((x) => x.id);
}
