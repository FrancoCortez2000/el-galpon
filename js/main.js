/* =============================================================================
   ARRANQUE
   -----------------------------------------------------------------------------
   Inicializa los módulos en orden. Cada módulo vive en js/modules/ y se
   registra en `window.Galpon`. Para sumar una sección nueva: creá su módulo,
   agregá el <script> en index.html (antes de este archivo) e inicializalo acá.
   ============================================================================= */
(function (G) {
  'use strict';

  const { $ } = G.dom;

  function initHero() {
    const heroArt = $('[data-hero-art]');
    if (!heroArt) return;
    /* La hamburguesa de la casa, doble, cayendo capa por capa.
       Se dibuja con la definición local para que no dependa de la base. */
    const product = G.catalog.product('la-galpon') || G.menu.products.find((p) => G.art.isBurger(p));
    if (!product) return;
    const variant = G.catalog.variant(product, 'doble');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* Siempre el dibujo (aunque el producto tenga foto): es la identidad del sitio */
    heroArt.innerHTML = G.art.render({ ...product, image: '' }, variant, reduceMotion ? {} : { dropFrom: 0 });
  }

  /** Datos que dependen de la configuración (local o de la base) */
  function renderSettings() {
    G.ui.bindConfig();
    G.ui.renderAnnouncement();
    G.ui.renderZones();
    G.hours.renderStatus();
    G.hours.renderTable($('[data-hours]'));
  }

  function init() {
    G.catalog.init();
    /* Si hay base, aplica la última carta guardada antes de dibujar */
    G.remote.init();
    G.cart.init();

    renderSettings();
    initHero();
    G.menuView.init({ listEl: $('[data-menu]'), tabsEl: $('[data-menu-tabs]') });
    G.order.init({ viewContainer: $('[data-order-view]') });
    G.ui.init();
    G.tracker.init();

    /* Carta nueva desde la base: redibuja todo lo que depende de ella */
    document.addEventListener('galpon:menu-updated', () => {
      renderSettings();
      G.menuView.render();
      G.cart.revalidate();
      G.order.refresh();
    });
    G.remote.refresh();

    /* El estado abierto/cerrado se refresca cada minuto */
    setInterval(() => G.hours.renderStatus(), 60 * 1000);
    /* Si la pestaña queda abierta un rato, vuelve a consultar la base al volver */
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') G.remote.refresh();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.Galpon);
