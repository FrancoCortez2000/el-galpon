const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGalpon } = require('./helpers/load');

const G = loadGalpon(['js/config.js', 'js/utils/helpers.js', 'js/modules/whatsapp.js', 'js/modules/tracker.js']);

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
