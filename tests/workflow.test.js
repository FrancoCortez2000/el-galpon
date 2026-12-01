const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'pages.yml'), 'utf8');

test('la publicación no corta un deploy que está en curso', () => {
  assert.match(yml, /cancel-in-progress:\s*false/);
});

test('el panel de administración no se publica', () => {
  assert.doesNotMatch(yml, /cp[^\n]*(admin|css\/pages)/);
});
