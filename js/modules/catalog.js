/* =============================================================================
   CATÁLOGO Y PRECIOS
   -----------------------------------------------------------------------------
   Consultas sobre la carta (buscar producto/variante, calcular precios),
   zonas de delivery y cálculo de totales del pedido. Es el único lugar con
   reglas de precios del lado de la página (la base las vuelve a
   calcular al registrar el pedido).
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const byId = new Map();

  G.catalog = {
    /** Se vuelve a llamar cada vez que llega una carta nueva de la base */
    init() {
      byId.clear();
      G.menu.products.forEach((p) => byId.set(p.id, p));
    },

    product(id) {
      return byId.get(id) || null;
    },

    /** Productos visibles de una categoría (los agotados se muestran igual) */
    productsIn(categoryId) {
      return G.menu.products.filter((p) => p.category === categoryId && p.available !== false);
    },

    /** Devuelve la variante pedida o la primera disponible (o null si no tiene). */
    variant(product, variantId) {
      if (!product || !product.variants || !product.variants.length) return null;
      return (
        product.variants.find((v) => v.id === variantId) ||
        product.variants.find((v) => !v.soldOut) ||
        product.variants[0]
      );
    },

    /** Extras elegidos (por id) que este producto admite, en el orden de la carta */
    extrasOf(product, ids = []) {
      if (!product || !product.extras || !ids.length) return [];
      return product.extras.filter((e) => ids.includes(e.id));
    },

    /** ¿Se puede pedir este producto + variante + extras ahora? */
    exists(productId, variantId, extraIds = []) {
      const p = byId.get(productId);
      if (!p || p.available === false || p.soldOut) return false;
      const extras = this.extrasOf(p, extraIds);
      if (extras.length !== extraIds.length || extras.some((e) => e.soldOut)) return false;
      if (!p.variants) return !variantId;
      const v = p.variants.find((x) => x.id === variantId);
      return Boolean(v && !v.soldOut);
    },

    unitPrice(product, variant, extras = []) {
      return product.price + (variant ? variant.delta || 0 : 0) + extras.reduce((s, e) => s + (e.price || 0), 0);
    },

    /** Nombre corto para tickets y mensajes: "La Galpón (Doble) + Panceta extra" */
    lineName(product, variant, extras = []) {
      const base = variant && product.variants.length > 1 ? `${product.name} (${variant.name})` : product.name;
      return extras.length ? `${base} + ${extras.map((e) => e.name).join(' + ')}` : base;
    },

    /* ------------------------------------------------------------ Zonas */
    zones() {
      return G.config.delivery.zones || [];
    },

    zone(id) {
      return this.zones().find((z) => z.id === id) || null;
    },
  };

  /* ---------------------------------------------------------------- Totales */
  G.pricing = {
    /**
     * @param {number} subtotal
     * @param {'delivery'|'pickup'} mode
     * @param {string} zoneId  barrio elegido (solo delivery)
     */
    totals(subtotal, mode, zoneId) {
      const { freeFrom } = G.config.delivery;
      const delivery = mode === 'delivery';
      const zone = delivery ? G.catalog.zone(zoneId) : null;
      const isFree = freeFrom != null && subtotal >= freeFrom;
      const deliveryFee = delivery && zone && !isFree && subtotal > 0 ? zone.fee : 0;
      return {
        subtotal,
        deliveryFee,
        total: subtotal + deliveryFee,
        isFree: delivery && isFree,
        /* Falta elegir barrio para saber el envío */
        feePending: delivery && !zone && !isFree,
        /* Cuánto falta para el envío gratis (0 si no aplica) */
        missingForFree: delivery && freeFrom != null && !isFree ? freeFrom - subtotal : 0,
      };
    },
  };
})(window.Galpon);
