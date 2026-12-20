import test from 'node:test';
import assert from 'node:assert/strict';
import { deSharepoint } from '../src/sharepoint.js';
import { deOracle } from '../src/oracle.js';

const ahora = Date.parse('2026-12-20T15:00:00Z');
const base = { Title: 'La DIAN anuncia nuevas fechas', FileRef: '/Prensa/Paginas/a b.aspx', ArticleStartDate: '2026-12-18T05:00:00Z', Created: '2026-12-18T20:12:52Z', PublishingPageContent: '<p>Texto&#58; uno <img src="/i.jpg"></p>' };

test('SharePoint: usa la hora de creación del mismo día y rutas completas', () => {
  const p = deSharepoint(base, 'https://www.dian.gov.co/Prensa', { ahora });
  assert.equal(p.published, '2026-12-18T20:12:52.000Z');
  assert.equal(p.url, 'https://www.dian.gov.co/Prensa/Paginas/a%20b.aspx');
  assert.equal(p.text, 'Texto: uno');
  assert.equal(p.image, 'https://www.dian.gov.co/i.jpg');
});

test('SharePoint: descarta páginas sin fecha, borradores y fechas futuras', () => {
  const o = 'https://a.gov.co';
  assert.equal(deSharepoint({ ...base, ArticleStartDate: null }, o, { ahora }), null);
  assert.ok(deSharepoint({ ...base, ArticleStartDate: null }, o, { ahora, sinFecha: true }));
  assert.equal(deSharepoint({ ...base, Estado: 'Borrador' }, o, { ahora }), null);
  assert.equal(deSharepoint({ ...base, ArticleStartDate: '2027-01-05T05:00:00Z' }, o, { ahora }), null);
});

test('un comunicado sin título propio toma el comienzo del texto', () => {
  const texto = 'Bogotá, 16 de diciembre de 2026. La DIAN amplió el plazo para declarar renta. Los contribuyentes podrán hacerlo hasta enero.';
  assert.equal(deSharepoint({ ...base, Title: 'Comunicado de Prensa No. 150', Lead: texto }, 'https://a.gov.co', { ahora }).title, 'La DIAN amplió el plazo para declarar renta. Los contribuyentes podrán hacerlo hasta enero.');
});

test('Oracle: arma el enlace público y exige título y fecha', () => {
  const it = { id: 'C1', slug: 'una_noticia', fields: { titulo_noticia: 'Una noticia', contenido_noticia: '<p>Hola</p>', fecha_noticia: { value: '2026-12-18T19:27:58.000Z' } } };
  assert.equal(deOracle(it, 'https://d.gov.co/n/').url, 'https://d.gov.co/n/una_noticia');
  assert.equal(deOracle({ ...it, fields: {} }, 'https://d.gov.co/n/'), null);
});
