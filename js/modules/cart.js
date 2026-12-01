/* =============================================================================
   CARRITO (estado del pedido)
   -----------------------------------------------------------------------------
   Guarda qué productos eligió el cliente, con qué opción y extras, y en qué
   cantidad. Persiste en localStorage para que el pedido no se pierda si se
   recarga la página.

   Una "línea" es producto + opción + extras: "La Galpón doble con panceta"
   y "La Galpón doble sin extras" son líneas distintas.

   Otros módulos se enteran de los cambios con `Galpon.cart.subscribe(fn)`.
   fn recibe (snapshot, change) donde change = { type, key }.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  /* v2: las líneas incluyen extras (los pedidos guardados con v1 se descartan) */
  const STORAGE_KEY = 'galpon:cart:v2';

  /** @type {{key:string, productId:string, variantId:string|null, extras:string[], qty:number}[]} */
  let lines = [];
  const listeners = new Set();

  /* El orden de los extras no importa: panceta+cheddar = cheddar+panceta */
  const makeKey = (productId, variantId, extras) =>
    [productId, variantId || '', [...extras].sort().join('+')].join('::');

  function persist() {
    G.storage.set(STORAGE_KEY, lines);
  }

  function emit(change) {
    persist();
    const snap = G.cart.snapshot();
    listeners.forEach((fn) => fn(snap, change));
  }

  const isValid = (l) => G.catalog.exists(l.productId, l.variantId, l.extras);

  G.cart = {
    init() {
      /* Descarta productos que ya no existen en la carta */
      const saved = G.storage.get(STORAGE_KEY, []);
      lines = Array.isArray(saved)
        ? saved
            .filter((l) => l && l.qty > 0)
            .map((l) => ({ ...l, extras: Array.isArray(l.extras) ? l.extras : [] }))
            .filter(isValid)
        : [];
    },

    add(productId, variantId = null, extras = [], qty = 1) {
      const key = makeKey(productId, variantId, extras);
      const line = lines.find((l) => l.key === key);
      if (line) line.qty += qty;
      else lines.push({ key, productId, variantId, extras: [...extras], qty });
      emit({ type: 'add', key });
    },

    setQty(key, qty) {
      const line = lines.find((l) => l.key === key);
      if (!line) return;
      if (qty <= 0) {
        lines = lines.filter((l) => l.key !== key);
        emit({ type: 'remove', key });
      } else {
        line.qty = qty;
        emit({ type: 'update', key });
      }
    },

    clear() {
      lines = [];
      emit({ type: 'clear' });
    },

    /**
     * Saca del pedido lo que ya no se puede pedir (producto, opción o extra
     * agotado o borrado en el panel). Se llama cuando llega una carta nueva.
     * Emite { type: 'prune', removed: [nombres] } si sacó algo.
     */
    revalidate() {
      const removed = [];
      lines = lines.filter((l) => {
        if (isValid(l)) return true;
        const product = G.catalog.product(l.productId);
        removed.push(product ? G.catalog.lineName(product, G.catalog.variant(product, l.variantId)) : l.productId);
        return false;
      });
      emit({ type: removed.length ? 'prune' : 'refresh', removed });
    },

    /** Cantidad total de un producto (todas sus opciones y extras) */
    qtyOf(productId) {
      return lines.reduce((sum, l) => (l.productId === productId ? sum + l.qty : sum), 0);
    },

    /** Foto del carrito con precios ya calculados */
    snapshot() {
      const enriched = lines.map((l) => {
        const product = G.catalog.product(l.productId);
        const variant = G.catalog.variant(product, l.variantId);
        const extras = G.catalog.extrasOf(product, l.extras);
        const unit = G.catalog.unitPrice(product, variant, extras);
        return {
          ...l,
          product,
          variant,
          extraItems: extras,
          name: G.catalog.lineName(product, variant, extras),
          unit,
          total: unit * l.qty,
        };
      });
      return {
        lines: enriched,
        count: enriched.reduce((s, l) => s + l.qty, 0),
        subtotal: enriched.reduce((s, l) => s + l.total, 0),
      };
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
})(window.Galpon);
