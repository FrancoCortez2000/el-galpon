/* =============================================================================
   CARGADOR PARA TESTS
   -----------------------------------------------------------------------------
   Los scripts del sitio no son módulos: se registran en `window.Galpon`.
   Acá se ejecutan en un contexto aislado de Node (node:vm) con un `window`
   mínimo, para probar la lógica sin navegador.
   ============================================================================= */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

/** localStorage en memoria (mismo contrato que el del navegador) */
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  };
}

/**
 * Ejecuta los archivos indicados (rutas relativas a la raíz) en orden.
 * @param {string[]} files
 * @returns {object} window.Galpon
 */
function loadGalpon(files) {
  const window = { localStorage: memoryStorage() };
  window.window = window;
  const context = vm.createContext(window);
  files.forEach((file) => {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  });
  return window.Galpon;
}

module.exports = { loadGalpon };
