const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGalpon } = require('./helpers/load');

const G = loadGalpon(['js/config.js', 'js/utils/helpers.js', 'js/modules/whatsapp.js', 'js/modules/tracker.js']);

const NOW = Date.parse('2026-12-04T23:00:00Z');
const demoOrder = (agoMs) => ({ number: 'K7Q4', phone: '', mode: 'delivery', status: 'Nuevo', createdAt: NOW - agoMs, checkedAt: NOW - agoMs, finalAt: null, demo: true });

test('restore: un pedido demo sigue desde el tiempo transcurrido', () => {
  const o = G.tracker.restore(demoOrder(40000), { now: NOW, apiEnabled: false });
  assert.equal(o.number, 'K7Q4');
  assert.equal(o.status, 'Listo');
});

test('restore: un pedido real sin base para consultarlo se descarta', () => {
  const { demo, ...real } = demoOrder(1000);
  assert.equal(G.tracker.restore(real, { now: NOW, apiEnabled: false }), null);
});

test('restore: un pedido de hace más de 48 h se descarta', () => {
  assert.equal(G.tracker.restore(demoOrder(49 * 60 * 60 * 1000), { now: NOW, apiEnabled: false }), null);
});

test('restore: sin nada guardado no hay pedido', () => {
  assert.equal(G.tracker.restore(null, { now: NOW, apiEnabled: false }), null);
});

test('demoStatus avanza por tiempo', () => {
  const s = G.tracker.demoStatus;
  assert.equal(s(0), 'Nuevo');
  assert.equal(s(14999), 'Nuevo');
  assert.equal(s(15000), 'En preparación');
  assert.equal(s(34999), 'En preparación');
  assert.equal(s(35000), 'Listo');
  assert.equal(s(60000), 'Entregado');
  assert.equal(s(600000), 'Entregado');
});
