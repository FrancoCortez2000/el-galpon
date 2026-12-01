/* =============================================================================
   PANEL › VENTAS
   -----------------------------------------------------------------------------
   Resumen de hoy, 7, 30 o 90 días: pedidos, total vendido, ticket promedio,
   ventas por día y productos más pedidos. No cuenta los cancelados.
   Solo rol admin.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { esc, money } = A.ui;
  const { $ } = G.dom;

  const RANGES = [
    [1, 'Hoy'],
    [7, '7 días'],
    [30, '30 días'],
    [90, '90 días'],
  ];

  let root = null;
  let days = 1;

  /** "2026-10-10" → "sáb 10/10" */
  function dayLabel(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return `${date.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')} ${d}/${m}`;
  }

  function render(data) {
    const s = data.summary;
    const body = $('[data-sales-body]', root);
    if (!s.orders && !s.cancelled) {
      body.innerHTML = `<div class="empty"><p><strong>Sin pedidos en este período.</strong></p><p>Los pedidos que entren por la página van a aparecer acá.</p></div>`;
      return;
    }
    body.innerHTML = `
      <dl class="stats">
        <div class="stat"><dt>Pedidos</dt><dd>${s.orders}</dd></div>
        <div class="stat"><dt>Vendido</dt><dd>${money(s.total)}</dd></div>
        <div class="stat"><dt>Ticket promedio</dt><dd>${money(s.average)}</dd></div>
        <div class="stat"><dt>Delivery / retiro</dt><dd>${s.delivery} / ${s.pickup}</dd></div>
      </dl>
      ${s.cancelled ? `<p class="muted">Además hubo ${s.cancelled} ${s.cancelled === 1 ? 'pedido cancelado' : 'pedidos cancelados'}, que no se cuentan.</p>` : ''}

      <div class="sales-tables">
        <section>
          <h2 class="sales-title">Por día</h2>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th scope="col">Día</th><th scope="col" class="num">Pedidos</th><th scope="col" class="num">Vendido</th></tr></thead>
              <tbody>${data.byDay.map((d) => `<tr><td>${esc(dayLabel(d.day))}</td><td class="num">${d.orders}</td><td class="num">${money(d.total)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </section>
        <section>
          <h2 class="sales-title">Más pedidos</h2>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th scope="col">Producto</th><th scope="col" class="num">Unidades</th><th scope="col" class="num">Facturado</th></tr></thead>
              <tbody>${data.topProducts.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${p.qty}</td><td class="num">${money(p.total)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </section>
      </div>`;
  }

  async function load() {
    $$range().forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days)));
    try {
      render(await A.client.rpc('admin_sales', { p_days: days }));
    } catch (err) {
      A.ui.fail(err);
    }
  }

  const $$range = () => G.dom.$$('[data-days]', root);

  A.views = A.views || {};
  A.views.ventas = {
    init(el) {
      root = el;
      root.innerHTML = `
        <div class="view-head">
          <h1 class="view-title">Ventas</h1>
          <div class="view-actions segmented" role="group" aria-label="Período">
            ${RANGES.map(([n, label]) => `<button type="button" class="segmented__btn" data-days="${n}" aria-pressed="false">${label}</button>`).join('')}
          </div>
        </div>
        <div data-sales-body><p class="muted">Cargando…</p></div>`;

      root.addEventListener('click', (e) => {
        const t = e.target.closest('[data-days]');
        if (!t) return;
        days = Number(t.dataset.days);
        load();
      });
    },

    show() {
      load();
    },
  };
})(window.Galpon);
