import test from 'node:test';
import assert from 'node:assert/strict';
import { enlacesDe, fechaEnTexto, leerArticulo } from '../src/pagina.js';

const ahora = Date.parse('2026-12-20T15:00:00Z');

test('entiende las fechas que escriben las entidades', () => {
  for (const t of ['17 diciembre 2026 Cartagena', 'Bogotá D. C., 17 de diciembre de 2026.', 'dic 17 2026 Consejo', 'Bogotá, 17/12/2026'])
    assert.equal(fechaEnTexto(t, ahora), '2026-12-17T17:00:00.000Z', t);
  assert.equal(fechaEnTexto('Plan 2026 - 2030', ahora), null);
  assert.equal(fechaEnTexto('del 24 de diciembre de 2026', ahora), null);
  assert.equal(fechaEnTexto('20 de diciembre de 2026', ahora), '2026-12-20T15:00:00.000Z');
});

test('toma solo los enlaces de noticias de la misma web, sin repetir', () => {
  const html = '<nav><a href="/noticias/menu">Menú</a></nav><div class="z"><a href="/noticias/una?r=1">Leer</a><a href="/noticias/una">Una noticia larga</a><a href="https://otra.co/noticias/x">x</a><a href="/tramites">t</a></div>';
  assert.deepEqual(enlacesDe(html, 'https://www.a.gov.co/', '^/noticias/.', '.z'), [{ url: 'https://www.a.gov.co/noticias/una', texto: 'Una noticia larga' }]);
});

test('saca título, fecha y resumen del artículo', () => {
  const html = '<title>Entidad</title><p>Ley 5 del 12/12/2009</p><h1>El DANE publica los datos de pobreza</h1><p>Bogotá D. C., 4 de diciembre de 2026. El Departamento Administrativo publicó hoy los resultados de la encuesta nacional.</p>';
  const a = leerArticulo(html, { url: 'https://d.gov.co/a/1-el-dane-publica-los-datos-de-pobreza', texto: 'Leer más' }, ahora);
  assert.equal(a.title, 'El DANE publica los datos de pobreza');
  assert.equal(a.published, '2026-12-04T17:00:00.000Z');
  assert.match(a.text, /^Bogotá D\. C\./);
});
