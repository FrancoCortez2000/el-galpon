/* =============================================================================
   INTERFAZ GENERAL
   -----------------------------------------------------------------------------
   Piezas de interfaz que no son de un solo módulo:
     - toast       aviso breve al agregar productos (en celulares)
     - sheet       el panel del pedido como hoja deslizable en celulares
     - orderBar    barra inferior "Ver mi pedido" en celulares
     - bindConfig  completa textos marcados con data-config desde config.js
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const { $, $$ } = G.dom;
  /* Debe coincidir con el breakpoint de css/sections/order.css */
  const sheetQuery = window.matchMedia('(max-width: 63.99em)');

  /* ----------------------------------------------------------------- Toast */
  let toastTimer = null;

  /**
   * @param {string} message
   * @param {{always?: boolean}} opts  always: mostrarlo también en escritorio
   */
  function toast(message, { always = false } = {}) {
    const el = $('[data-toast]');
    if (!el) return;
    /* El texto siempre se actualiza (lo anuncian los lectores de pantalla),
       pero solo se ve en celulares: en escritorio la comanda ya está a la vista. */
    el.textContent = message;
    if (always || sheetQuery.matches) el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), always ? 5000 : 2200);
  }

  /* ------------------------------------------------- Aviso arriba de todo */
  function renderAnnouncement() {
    const el = $('[data-announcement]');
    if (!el) return;
    const messages = [];
    if (G.config.demo) messages.push('Proyecto de portfolio: los pedidos no son reales.');
    if (!G.config.ordersOpen) messages.push('Pausamos los pedidos por un rato. Volvé a intentar en unos minutos.');
    if (G.config.notice) messages.push(G.config.notice);
    el.hidden = !messages.length;
    el.classList.toggle('is-paused', !G.config.ordersOpen);
    $('p', el).textContent = messages.join(' ');
  }

  /* ------------------------------------------- Zonas (sección Horarios) */
  function renderZones() {
    const list = $('[data-zones]');
    if (list) {
      list.innerHTML = G.catalog
        .zones()
        .map((z) => `<div><dt>${G.dom.esc(z.name)}</dt><dd>${G.format.money(z.fee)}</dd></div>`)
        .join('');
    }
    const free = $('[data-free-from]');
    if (free) {
      const { freeFrom } = G.config.delivery;
      free.hidden = freeFrom == null;
      if (freeFrom != null) free.textContent = `Envío gratis en pedidos desde ${G.format.money(freeFrom)}.`;
    }
  }

  /* ---------------------------------------------------------- Hoja (sheet) */
  let panel, backdrop, bar, barButton, lastFocus;

  function openSheet() {
    if (!sheetQuery.matches) return;
    lastFocus = document.activeElement;
    panel.classList.add('is-open');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    backdrop.hidden = false;
    document.documentElement.classList.add('is-locked');
    barButton.setAttribute('aria-expanded', 'true');
    $('#order-title').focus();
  }

  function closeSheet() {
    if (!panel.classList.contains('is-open')) return;
    panel.classList.remove('is-open');
    panel.removeAttribute('role');
    panel.removeAttribute('aria-modal');
    backdrop.hidden = true;
    document.documentElement.classList.remove('is-locked');
    barButton.setAttribute('aria-expanded', 'false');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  /* Mantiene el foco del teclado dentro de la hoja abierta */
  function trapFocus(e) {
    if (e.key !== 'Tab' || !panel.classList.contains('is-open')) return;
    const focusables = $$('button, a[href], input, textarea, select, [tabindex="0"]', panel).filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------ Barra inferior */
  function updateBar() {
    const snap = G.cart.snapshot();
    const hasItems = snap.count > 0;
    bar.hidden = !hasItems;
    document.body.classList.toggle('has-order-bar', hasItems);
    $('[data-bar-count]', bar).textContent = `${snap.count} ${snap.count === 1 ? 'producto' : 'productos'}`;
    $('[data-bar-total]', bar).textContent = G.format.money(G.order.currentTotal());
    /* Sin productos se cierra la hoja, salvo que esté mostrando el pedido recién hecho */
    if (!hasItems && !G.order.isSent()) closeSheet();
  }

  function bumpBar() {
    bar.classList.remove('is-bump');
    void bar.offsetWidth; // reinicia la animación
    bar.classList.add('is-bump');
  }

  /* ------------------------------------------------------- Textos config */
  function bindConfig() {
    $$('[data-config]').forEach((el) => {
      const value = G.dom.get(G.config, el.dataset.config);
      if (value != null) el.textContent = el.dataset.configFormat === 'money' ? G.format.money(value) : value;
    });
    $$('[data-config-href]').forEach((el) => {
      const value = G.dom.get(G.config, el.dataset.configHref);
      if (value) el.href = value;
    });
    /* Links que dependen de datos opcionales */
    const ig = $('[data-instagram]');
    if (ig) {
      /* En la demo no se muestra aunque haya un usuario cargado */
      const handle = G.config.demo ? '' : G.config.instagram;
      ig.closest('li, p').hidden = !handle;
      if (handle) {
        ig.href = `https://instagram.com/${encodeURIComponent(handle)}`;
        ig.textContent = `@${handle}`;
      }
    }
    $$('[data-whatsapp-link]').forEach((el) => {
      /* En la demo el número no es real: el link no se muestra */
      el.closest('li, p').hidden = Boolean(G.config.demo);
      el.href = `https://wa.me/${G.config.whatsapp}`;
    });
    /* Si quedaron ocultos todos los links del pie, la lista tampoco ocupa lugar */
    const footerLinks = $('.site-footer__links');
    if (footerLinks) footerLinks.hidden = $$('li', footerLinks).every((li) => li.hidden);
    /* Textos que cambian en la demo (ej. "se abre WhatsApp" → "te mostramos el mensaje") */
    if (G.config.demo) {
      $$('[data-demo-text]').forEach((el) => {
        el.textContent = el.dataset.demoText;
      });
    }
    $$('[data-year]').forEach((el) => {
      el.textContent = new Date().getFullYear();
    });
  }

  /* ------------------------------------------------------------------ API */
  G.ui = {
    toast,
    bindConfig,
    renderAnnouncement,
    renderZones,

    init() {
      panel = $('[data-order]');
      backdrop = $('[data-sheet-backdrop]');
      bar = $('[data-order-bar]');
      barButton = $('button', bar);

      barButton.addEventListener('click', openSheet);
      backdrop.addEventListener('click', closeSheet);
      $$('[data-sheet-close]').forEach((b) => b.addEventListener('click', closeSheet));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeSheet();
        trapFocus(e);
      });
      /* Si se agranda la ventana con la hoja abierta, se cierra */
      sheetQuery.addEventListener('change', closeSheet);
      /* "Ver el seguimiento": la hoja se cierra para dejar ver el header */
      document.addEventListener('galpon:show-tracker', closeSheet);

      G.cart.subscribe((_, change) => {
        updateBar();
        if (change.type === 'add') bumpBar();
        if (change.type === 'prune') {
          const names = change.removed.join(', ');
          toast(`Sacamos de tu pedido: ${names}. Se agotó recién.`, { always: true });
        }
      });
      document.addEventListener('galpon:order-change', updateBar);
      updateBar();
    },
  };
})(window.Galpon);
