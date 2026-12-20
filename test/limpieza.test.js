import test from 'node:test';
import assert from 'node:assert/strict';
import { clasificar, limpiarTitulo, limpiarTexto, partirPost, preparar } from '../src/limpieza.js';
import { temasDe } from '../src/temas.js';
import { agrupar } from '../src/agrupar.js';
import { redesCaidas, rutaPermitida } from '../src/fuentes.js';
import { tocaLeer } from '../src/monitor.js';

test('las notificaciones a particulares no se publican', () => {
  assert.equal(clasificar('web', 'Notificación por aviso Juan Pérez', ''), null);
  assert.equal(clasificar('web', 'Radicado PQRSD', 'x'), null);
  assert.equal(clasificar('web', 'Anónima 123', 'a\n Documento\n x.pdf'), null);
  assert.equal(clasificar('web', 'respuesta de agradecimiento y reconocimiento 104', ''), null);
  assert.equal(clasificar('web', 'Auto 12', 'x\n Archivo\n a.pdf\n Fecha fijación\n Thursday'), null);
});
test('de los portales mixtos solo se aceptan las rutas de noticias', () => {
  assert.equal(rutaPermitida('policia', 'web', 'https://www.policia.gov.co/notificacion/juan-perez'), false);
  assert.equal(rutaPermitida('policia', 'web', 'https://www.policia.gov.co/noticia/operativo'), true);
  assert.equal(rutaPermitida('policia', 'x', 'https://x.com/a/status/1'), true);
  assert.equal(rutaPermitida('minambiente', 'web', 'https://www.minambiente.gov.co/x'), true);
});
test('espacia las redes y las fuentes que fallan', () => {
  const ahora = Date.parse('2026-12-19T12:00:00Z');
  const hace = (min) => ({ ultimoIntento: new Date(ahora - min * 60000).toISOString() });
  assert.equal(tocaLeer({ puente: true }, undefined, ahora), true);
  assert.equal(tocaLeer({ puente: true }, hace(20), ahora), false);
  assert.equal(tocaLeer({ puente: true }, hace(60), ahora), true);
  assert.equal(tocaLeer({ puente: true }, { ...hace(3), errores: 1 }, ahora), true);
  assert.equal(tocaLeer({ puente: true }, { ...hace(61), errores: 300 }, ahora), true);
  assert.equal(tocaLeer({ puente: false }, hace(5), ahora), true);
  assert.equal(tocaLeer({ puente: false }, { ...hace(300), errores: 300 }, ahora), false);
  assert.equal(tocaLeer({ puente: false }, { ...hace(721), errores: 300 }, ahora), true);
});
test('los banners no son noticias', () => {
  assert.equal(clasificar('web', 'Incorpórate como Patrullero', 'x\n Banner Imagen\nvk\n'), null);
});
test('distingue boletines de noticias', () => {
  assert.equal(clasificar('web', '353_ITD_DICIEMBRE_19_2026', ''), 'documento');
  assert.equal(clasificar('web', '137_CE_ VARIOS RÍOS', 'x\n Archivo\n a.pdf'), 'noticia');
  assert.equal(clasificar('web', 'Ley X', 'Estado\nNo. de Proyecto\nCámara'), 'documento');
  assert.equal(clasificar('web', 'Capturan a 14 integrantes de una red', 'texto'), 'noticia');
  assert.equal(clasificar('x', 'Notificación por aviso', ''), 'noticia');
});
test('limpia títulos', () => {
  assert.equal(limpiarTitulo('137_CE_ VARIOS RÍOS'), 'VARIOS RÍOS');
  assert.equal(limpiarTitulo('353_BAH_DICIEMBRE_19_2026_1100', 'x\n Boletín de Alertas Hidrológicas (BAH)\n y'), 'Boletín de Alertas Hidrológicas: 19 de diciembre, 11:00');
  assert.equal(limpiarTitulo('786 títulos en el Cauca'), '786 títulos en el Cauca');
});
test('quita autor, fecha y etiquetas internas', () => {
  const t = 'Ejército liberó a ciudadano\nMEBS\nMar, 15/12/2026 - 11:46\n La víctima fue retenida.\nTropas avanzan.';
  assert.equal(limpiarTexto(t, 'Ejército liberó a ciudadano'), 'La víctima fue retenida.\nTropas avanzan.');
  assert.equal(limpiarTexto('Hola.\nThe post Hola appeared first on DPS.', 'X'), 'Hola.');
});
test('limpiar dos veces da lo mismo', () => {
  const a = preparar('web', { titulo: 'Título', texto: 'Título\nautor.x\nVie, 18/12/2026 - 16:15\n Cuerpo real.' });
  assert.deepEqual(preparar('web', a), a);
});
test('parte los posts sin perder texto', () => {
  assert.deepEqual(partirPost('Corto\nresto'), { titulo: 'Corto', texto: 'resto' });
  const p = partirPost('La plenaria aprobó hoy el articulado del proyecto. ' + 'Y sigue con más detalles '.repeat(10));
  assert.equal(p.titulo, 'La plenaria aprobó hoy el articulado del proyecto.');
  assert.ok(partirPost('palabra '.repeat(60)).titulo.length <= 151);
});
test('asigna temas sin importar tildes', () => {
  assert.deepEqual(temasDe({ titulo: 'Inscripciones abiertas', texto: 'Convocatoria de Educación' }), ['empleo', 'educacion']);
  assert.deepEqual(temasDe({ titulo: 'Novena de Navidad' }), []);
});
test('agrupa el mismo mensaje en varias redes', () => {
  const base = { entidad: 'a', texto: '', imagen: null, fecha: '2026-12-19T10:00:00Z' };
  const titulo = 'Treinta y cinco bienes arqueológicos regresan a Colombia';
  const r = agrupar([
    { ...base, id: '1', red: 'facebook', titulo, url: 'f' },
    { ...base, id: '2', red: 'x', titulo: titulo + ' https://t.co/x', url: 'x' },
    { ...base, id: '3', red: 'x', titulo: 'Otra cosa distinta que no tiene nada que ver', url: 'y' },
    { ...base, id: '4', entidad: 'b', red: 'x', titulo, url: 'z' },
  ]);
  assert.equal(r.length, 3);
  assert.equal(r[0].id, '2');
  assert.deepEqual(r[0].tambien, [{ red: 'facebook', url: 'f' }]);
});
test('detecta una red caída y no confunde fallos sueltos', () => {
  const feeds = ['x', 'tiktok'].flatMap((red) => Array.from({ length: 10 }, (_, i) => ({ red, clave: red + i })));
  const t = '2026-12-19T12:00:00Z';
  const st = Object.fromEntries(feeds.map((f, i) => [f.clave, { ultimoIntento: t, ultimoOk: t, errores: f.red === 'x' || i === 12 ? 1 : 0 }]));
  assert.deepEqual(redesCaidas(feeds, st), [{ red: 'x', ultimoOk: t }]);
  assert.deepEqual(redesCaidas(feeds, {}), []);
});
