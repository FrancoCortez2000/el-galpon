const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGalpon } = require('./helpers/load');

const G = loadGalpon(['js/config.js']);

/* Un alias de CBU/CVU tiene entre 6 y 20 caracteres: uno más largo nunca
   puede ser de una persona real, así nadie transfiere a un tercero. */
test('el alias de la demo no puede existir de verdad', () => {
  assert.ok(G.config.transfer.alias.length > 20, G.config.transfer.alias);
});
