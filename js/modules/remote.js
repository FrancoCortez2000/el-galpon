/* =============================================================================
   CARTA REMOTA (desde la base de datos)
   -----------------------------------------------------------------------------
   Si hay base conectada:
     1. Al cargar, muestra al instante la última carta guardada en el
        navegador (si hay), o la de js/data/menu.js.
     2. Pide la carta actualizada a la base y, si cambió, la aplica y
        avisa con el evento 'galpon:menu-updated'.
   Si la base no responde, el sitio sigue funcionando con lo que tiene.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const STORAGE_KEY = 'galpon:remote:v2';

  /* La carta original de js/data/menu.js: de ahí salen las ilustraciones */
  let local = null;
  let currentHash = '';

  const pattiesFromName = (name) => (/triple/i.test(name) ? 3 : /doble/i.test(name) ? 2 : 1);

  /** Convierte la respuesta de la base al formato de js/data/menu.js */
  function normalize(data) {
    const localById = new Map(local.products.map((p) => [p.id, p]));

    const categories = (data.categories || []).map((c) => ({
      id: c.id,
      name: c.name,
      note: c.note || '',
      layout: c.layout === 'full' ? 'full' : 'compact',
    }));

    const products = (data.products || []).map((p) => {
      const lp = localById.get(p.id);
      const variants = (p.variants || []).map((v) => {
        const lv = lp && lp.variants ? lp.variants.find((x) => x.id === v.id) : null;
        return {
          id: v.id,
          name: v.name,
          delta: Number(v.delta) || 0,
          patties: v.patties || (lv && lv.patties) || pattiesFromName(v.name),
          soldOut: Boolean(v.soldOut),
          art: lv ? lv.art : undefined,
        };
      });
      return {
        id: p.id,
        category: p.category,
        name: p.name,
        description: p.description || '',
        price: Number(p.price) || 0,
        tag: p.tag || '',
        soldOut: Boolean(p.soldOut),
        image: p.image || (lp && lp.image) || '',
        variantLabel: p.variantLabel || (lp && lp.variantLabel) || '',
        variants: variants.length ? variants : undefined,
        extras: (p.extras || []).map((e) => ({
          id: e.id,
          name: e.name,
          price: Number(e.price) || 0,
          soldOut: Boolean(e.soldOut),
        })),
        art: lp ? lp.art : undefined,
      };
    });

    return { categories, products };
  }

  function applySettings(s = {}, zones) {
    const c = G.config;
    if (typeof s.ordersOpen === 'boolean') c.ordersOpen = s.ordersOpen;
    c.notice = s.notice || '';
    if (s.whatsapp) c.whatsapp = s.whatsapp;
    if ('freeFrom' in s) c.delivery.freeFrom = s.freeFrom || null;
    if (s.deliveryEta) c.delivery.eta = s.deliveryEta;
    if (s.pickupEta) c.pickup.eta = s.pickupEta;
    if ('alias' in s) c.transfer.alias = s.alias || '';
    if ('holder' in s) c.transfer.holder = s.holder || '';
    if (Array.isArray(zones)) c.delivery.zones = zones.map((z) => ({ id: z.id, name: z.name, fee: Number(z.fee) || 0 }));
    if (s.address) {
      if (s.address.street) c.address.street = s.address.street;
      if (s.address.city) c.address.city = s.address.city;
      if (s.address.mapsUrl) c.address.mapsUrl = s.address.mapsUrl;
    }
    if ('instagram' in s) c.instagram = s.instagram || '';
    /* Horarios: { "0": [["19:30","00:30"]], … } (0 = domingo) */
    if (s.schedule && Object.keys(s.schedule).length) c.schedule = s.schedule;
  }

  function apply(data) {
    const menu = normalize(data);
    /* Una base vacía o rota no puede dejar el sitio sin carta */
    if (!menu.products.length || !menu.categories.length) return false;
    G.menu = menu;
    applySettings(data.settings, data.zones);
    G.catalog.init();
    return true;
  }

  /* `updatedAt` cambia en cada consulta: no cuenta como cambio de carta */
  const hashOf = (data) => JSON.stringify({ ...data, updatedAt: null });

  G.remote = {
    /** Guarda la carta local y aplica la última copia de la base (sin red) */
    init() {
      local = { categories: G.menu.categories, products: G.menu.products };
      if (!G.api.enabled()) return;
      const cached = G.storage.get(STORAGE_KEY, null);
      if (cached && cached.data && apply(cached.data)) currentHash = hashOf(cached.data);
    },

    /**
     * Pide la carta a la base. Devuelve true si cambió algo.
     * Nunca lanza errores: si falla, el sitio sigue con lo que tenía.
     */
    async refresh() {
      if (!G.api.enabled()) return false;
      try {
        const data = await G.api.getMenu();
        const hash = hashOf(data);
        if (hash === currentHash) return false;
        if (!apply(data)) return false;
        currentHash = hash;
        G.storage.set(STORAGE_KEY, { savedAt: Date.now(), data });
        document.dispatchEvent(new CustomEvent('galpon:menu-updated'));
        return true;
      } catch (err) {
        console.warn('[El Galpón] No se pudo leer la base:', err.message);
        return false;
      }
    },
  };
})(window.Galpon);
