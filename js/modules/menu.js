/* =============================================================================
   MENÚ
   -----------------------------------------------------------------------------
   Dibuja la carta a partir de G.menu (js/data/menu.js o la base), maneja
   la elección de variantes (tamaño, sabor) y el botón "Agregar".
   Se vuelve a dibujar cuando llega una carta nueva de la base.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const { esc } = G.dom;
  const money = (n) => G.format.money(n);

  /* ------------------------------------------------------------- Templates */
  function variantsTemplate(product, selected) {
    if (!product.variants || product.variants.length < 2) return '';
    const name = `v-${product.id}`;
    const options = product.variants
      .map((v) => `
        <label class="choice${v.soldOut ? ' is-sold-out' : ''}">
          <input type="radio" name="${esc(name)}" value="${esc(v.id)}"${v === selected ? ' checked' : ''}${v.soldOut ? ' disabled' : ''}>
          <span>${esc(v.name)}${v.soldOut ? ' <small>agotado</small>' : v.delta ? ` <small>+${money(v.delta)}</small>` : ''}</span>
        </label>`)
      .join('');
    return `
      <fieldset class="dish__variants">
        <legend class="visually-hidden">Elegí ${esc(product.variantLabel || 'una opción')}</legend>
        ${options}
      </fieldset>`;
  }

  /* Extras plegados: no llenan la carta, se abren si el cliente quiere */
  function extrasTemplate(product) {
    const extras = product.extras || [];
    if (!extras.length) return '';
    const options = extras
      .map((e) => `
        <label class="choice choice--check${e.soldOut ? ' is-sold-out' : ''}">
          <input type="checkbox" value="${esc(e.id)}" data-extra${e.soldOut ? ' disabled' : ''}>
          <span>${esc(e.name)} <small>${e.soldOut ? 'agotado' : `+${money(e.price)}`}</small></span>
        </label>`)
      .join('');
    return `
      <details class="dish__extras">
        <summary>Agregar extras <span class="dish__extras-count" data-extras-count></span></summary>
        <fieldset class="dish__extras-list">
          <legend class="visually-hidden">Extras para ${esc(product.name)}</legend>
          ${options}
        </fieldset>
      </details>`;
  }

  function dishTemplate(product, layout) {
    const variant = G.catalog.variant(product, null);
    const soldOut = product.soldOut || (variant && variant.soldOut);
    return `
      <article class="dish dish--${layout}${soldOut ? ' is-sold-out' : ''}" data-product="${esc(product.id)}">
        <div class="dish__art" data-art>${G.art.render(product, variant)}</div>
        <div class="dish__body">
          <div class="dish__intro">
            <div class="dish__title">
              <h4 class="dish__name">${esc(product.name)}</h4>
              ${product.tag && !soldOut ? `<span class="dish__tag">${esc(product.tag)}</span>` : ''}
            </div>
            <p class="dish__desc">${esc(product.description)}</p>
          </div>
          ${soldOut ? '' : variantsTemplate(product, variant)}
          ${soldOut ? '' : extrasTemplate(product)}
          <div class="dish__foot">
            <span class="dish__price" data-price>${money(G.catalog.unitPrice(product, variant))}</span>
            <span class="dish__in-cart" data-in-cart></span>
            ${soldOut
              ? '<span class="dish__sold-out">Agotado por hoy</span>'
              : `<button class="btn btn--primary dish__add" type="button" data-add aria-label="Agregar ${esc(product.name)} al pedido">Agregar</button>`}
          </div>
        </div>
      </article>`;
  }

  function categoryTemplate(category) {
    const items = G.catalog.productsIn(category.id);
    if (!items.length) return '';
    const layout = category.layout || 'full';
    return `
      <section class="menu-category menu-category--${layout}" id="cat-${esc(category.id)}" aria-labelledby="cat-${esc(category.id)}-title" data-category="${esc(category.id)}">
        <header class="menu-category__head">
          <h3 class="menu-category__title" id="cat-${esc(category.id)}-title">${esc(category.name)}</h3>
          ${category.note ? `<p class="menu-category__note">${esc(category.note)}</p>` : ''}
        </header>
        <div class="menu-list">${items.map((p) => dishTemplate(p, layout)).join('')}</div>
      </section>`;
  }

  /* --------------------------------------------------------------- Helpers */
  function selectedVariant(dishEl, product) {
    const checked = dishEl.querySelector('input[type="radio"]:checked');
    return G.catalog.variant(product, checked ? checked.value : null);
  }

  function selectedExtras(dishEl, product) {
    const ids = G.dom.$$('[data-extra]:checked', dishEl).map((i) => i.value);
    return G.catalog.extrasOf(product, ids);
  }

  /** Precio del plato con la opción y los extras marcados */
  function updatePrice(dishEl, product) {
    const extras = selectedExtras(dishEl, product);
    dishEl.querySelector('[data-price]').textContent = money(G.catalog.unitPrice(product, selectedVariant(dishEl, product), extras));
    const count = dishEl.querySelector('[data-extras-count]');
    if (count) count.textContent = extras.length ? `(${extras.length})` : '';
  }

  /* Al cambiar de variante: actualiza precio e ilustración.
     Si la hamburguesa crece (simple → doble), solo caen las capas nuevas. */
  function onVariantChange(dishEl, product, prevVariant) {
    const variant = selectedVariant(dishEl, product);
    updatePrice(dishEl, product);
    /* Con foto no hay nada que redibujar */
    if (product.image) return variant;

    let opts = {};
    if (G.art.isBurger(product)) {
      const before = (prevVariant && prevVariant.patties) || 1;
      const after = variant.patties || 1;
      if (after > before) opts = { dropFrom: G.art.firstNewLayer(product, before) };
    }
    dishEl.querySelector('[data-art]').innerHTML = G.art.render(product, variant, opts);
    return variant;
  }

  /** Marca en cada plato cuántos hay en el pedido */
  function syncInCart() {
    G.dom.$$('[data-product]', root).forEach((el) => {
      const qty = G.cart.qtyOf(el.dataset.product);
      el.querySelector('[data-in-cart]').textContent = qty ? `${qty} en tu pedido` : '';
      el.classList.toggle('is-in-cart', qty > 0);
    });
  }

  /* Resalta la categoría visible en la barra de pestañas */
  let spy = null;
  function setupScrollSpy() {
    if (spy) spy.disconnect();
    if (!tabsEl || !('IntersectionObserver' in window)) return;
    const tabs = G.dom.$$('[data-tab]', tabsEl);
    spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.dataset.category;
          tabs.forEach((t) => {
            const active = t.dataset.tab === id;
            t.classList.toggle('is-active', active);
            if (active) t.setAttribute('aria-current', 'true');
            else t.removeAttribute('aria-current');
          });
        });
      },
      { rootMargin: '-35% 0px -60% 0px' }
    );
    G.dom.$$('[data-category]', root).forEach((s) => spy.observe(s));
  }

  /* ------------------------------------------------------------ Estado */
  let root = null;
  let tabsEl = null;
  /* Variante elegida de cada plato, para animar solo las capas nuevas */
  const current = new Map();

  G.menuView = {
    init({ listEl, tabsEl: tabs }) {
      root = listEl;
      tabsEl = tabs;
      if (!root) return;

      root.addEventListener('change', (e) => {
        const dishEl = e.target.closest('[data-product]');
        if (!dishEl) return;
        const product = G.catalog.product(dishEl.dataset.product);
        if (e.target.matches('[data-extra]')) {
          updatePrice(dishEl, product);
        } else if (e.target.matches('input[type="radio"]')) {
          const prev = current.get(product.id) || G.catalog.variant(product, null);
          current.set(product.id, onVariantChange(dishEl, product, prev));
        }
      });

      root.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add]');
        if (!btn) return;
        const dishEl = btn.closest('[data-product]');
        const product = G.catalog.product(dishEl.dataset.product);
        const variant = selectedVariant(dishEl, product);
        const extras = selectedExtras(dishEl, product);
        const extraIds = extras.map((x) => x.id);
        if (!G.catalog.exists(product.id, variant ? variant.id : null, extraIds)) return;
        G.cart.add(product.id, variant ? variant.id : null, extraIds);
        G.ui.toast(`Agregaste ${G.catalog.lineName(product, variant, extras)}`);

        /* Los extras quedan desmarcados para el próximo (la opción se mantiene) */
        if (extras.length) {
          G.dom.$$('[data-extra]:checked', dishEl).forEach((i) => { i.checked = false; });
          updatePrice(dishEl, product);
        }
      });

      G.cart.subscribe(syncInCart);
      this.render();
    },

    /** Dibuja (o vuelve a dibujar) toda la carta */
    render() {
      if (!root) return;
      current.clear();
      const categories = G.menu.categories.filter((c) => G.catalog.productsIn(c.id).length);
      root.innerHTML = categories.map(categoryTemplate).join('');

      if (tabsEl) {
        tabsEl.innerHTML = categories
          .map((c) => `<a class="menu-tab" href="#cat-${esc(c.id)}" data-tab="${esc(c.id)}">${esc(c.name)}</a>`)
          .join('');
      }
      setupScrollSpy();
      syncInCart();
    },
  };
})(window.Galpon);
