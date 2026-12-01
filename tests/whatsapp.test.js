const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGalpon } = require('./helpers/load');

const G = loadGalpon(['js/config.js', 'js/utils/helpers.js', 'js/modules/whatsapp.js']);

test('toHtml: negritas, saltos y escape', () => {
  assert.equal(
    G.whatsapp.toHtml('Hola\n*Pedido #K7Q4*\n<b>x</b>'),
    'Hola<br><strong>Pedido #K7Q4</strong><br>&lt;b&gt;x&lt;/b&gt;'
  );
});
