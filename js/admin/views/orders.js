/* =============================================================================
   PANEL › PEDIDOS (lo que antes era la pantalla de cocina)
   -----------------------------------------------------------------------------
   Tablero en tres columnas: Nuevos → En preparación → Listos.
     · Se actualiza solo cada 10 segundos, aunque estés en otra sección.
     · Suena un aviso con cada pedido nuevo (hay que activarlo una vez:
       los navegadores no dejan sonar sin un toque previo).
     · El interruptor "Tomando pedidos" pausa la página.
   Lo usan los dos roles: admin y cocina.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { esc, money } = A.ui;
  const { $ } = G.dom;

  const POLL_MS = 10000;
  const LATE_MINUTES = 30;

  const COLUMNS = [
    { status: 'Nuevo', title: 'Nuevos', next: 'En preparación', nextLabel: 'Empezar' },
    { status: 'En preparación', title: 'En preparación', next: 'Listo', nextLabel: 'Marcar listo', prev: 'Nuevo' },
    { status: 'Listo', title: 'Listos', next: 'Entregado', nextLabel: 'Entregado', prev: 'En preparación' },
  ];

  const state = {
    orders: [],
    ordersOpen: true,
    lastSync: null,
    serverOffset: 0,
    known: null, // números ya vistos, para detectar los nuevos
    soundOn: false,
    timer: null,
    busy: false,
  };

  let root = null;

  /* ---------------------------------------------------------------- Tiempo */
  const now = () => Date.now() + state.serverOffset;
  const minutesAgo = (iso) => Math.max(0, Math.floor((now() - new Date(iso).getTime()) / 60000));

  function timeLabel(iso) {
    const hhmm = new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const m = minutesAgo(iso);
    const ago = m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h ${m % 60} min`;
    return `${hhmm}, ${ago}`;
  }

  /* ------------------------------------------------------------- Plantillas */
  function shellTemplate() {
    return `
      <div class="view-head">
        <h1 class="view-title">Pedidos</h1>
        <div class="view-actions">
          <button type="button" class="switch" data-toggle-open aria-pressed="true">
            <span class="switch__track" aria-hidden="true"></span>
            <span data-open-label>Tomando pedidos</span>
          </button>
          <button type="button" class="btn btn--ghost btn--sm" data-toggle-sound aria-pressed="false">Activar sonido</button>
          <button type="button" class="btn btn--ghost btn--sm" data-refresh>Actualizar</button>
        </div>
      </div>
      <div class="orders-status">
        <p data-sync aria-live="polite">Cargando pedidos…</p>
        <p class="orders-status__paused" data-paused-note hidden>Los pedidos están pausados: la página no deja enviar pedidos nuevos.</p>
      </div>
      <div class="board" data-board></div>
      <details class="closed">
        <summary data-closed-summary>Cerrados en las últimas 12 horas</summary>
        <div data-closed-list></div>
      </details>`;
  }

  function itemTemplate(line) {
    /* "2 x La Galpón (Doble)" → cantidad en negrita */
    const m = /^(\d+)\s*x\s+(.*)$/.exec(line);
    return m ? `<li><strong>${esc(m[1])} x</strong> ${esc(m[2])}</li>` : `<li>${esc(line)}</li>`;
  }

  function ticketTemplate(o, column) {
    const delivery = o.mode === 'delivery';
    const late = ['Nuevo', 'En preparación'].includes(o.status) && minutesAgo(o.date) >= LATE_MINUTES;
    const phoneDigits = o.phone.replace(/[^\d+]/g, '');
    const payment = o.cashAmount ? `${o.payment} (paga con ${o.cashAmount})` : o.payment;

    return `
      <article class="ticket${late ? ' is-late' : ''}" data-number="${esc(o.number)}">
        <header class="ticket__head">
          <span class="ticket__number">#${esc(o.number)}</span>
          <span class="ticket__time">${esc(timeLabel(o.date))}</span>
        </header>
        <p class="ticket__mode ticket__mode--${delivery ? 'delivery' : 'pickup'}">
          ${delivery ? `Delivery a ${esc(o.zone || 'barrio sin indicar')}` : 'Retiro en el local'}
        </p>
        <ul class="ticket__items">${o.items.map(itemTemplate).join('')}</ul>
        ${o.notes ? `<p class="ticket__notes">${esc(o.notes)}</p>` : ''}
        <dl class="ticket__meta">
          <div><dt>Cliente</dt><dd>${esc(o.name)}${phoneDigits ? ` <a href="tel:${esc(phoneDigits)}">${esc(o.phone)}</a>` : ''}</dd></div>
          ${delivery ? `<div><dt>Dirección</dt><dd>${esc(o.address)}${o.reference ? ` (${esc(o.reference)})` : ''}</dd></div>` : ''}
          <div><dt>Pago</dt><dd>${esc(payment)}</dd></div>
          <div class="ticket__total"><dt>Total</dt><dd>${money(o.total)}</dd></div>
        </dl>
        ${o.systemNotes ? `<p class="ticket__system">${esc(o.systemNotes)}</p>` : ''}
        <div class="ticket__actions">
          <button type="button" class="btn btn--primary btn--sm" data-move="${esc(column.next)}">${esc(column.nextLabel)}</button>
          ${column.prev ? `<button type="button" class="link-btn" data-move="${esc(column.prev)}">Volver atrás</button>` : ''}
          <button type="button" class="link-btn link-btn--danger ticket__cancel" data-cancel>Cancelar</button>
        </div>
      </article>`;
  }

  function render() {
    if (!root) return;
    const byOldest = (a, b) => new Date(a.date) - new Date(b.date);

    $('[data-board]', root).innerHTML = COLUMNS.map((col) => {
      const list = state.orders.filter((o) => o.status === col.status).sort(byOldest);
      const id = `col-${G.text.slug(col.status)}`;
      return `
        <section class="board__col" aria-labelledby="${id}">
          <h2 class="board__title" id="${id}">${esc(col.title)} <span class="count">${list.length}</span></h2>
          <div class="board__list">
            ${list.length ? list.map((o) => ticketTemplate(o, col)).join('') : '<p class="muted">Sin pedidos.</p>'}
          </div>
        </section>`;
    }).join('');

    /* Cerrados: entregados y cancelados */
    const closed = state.orders
      .filter((o) => o.status === 'Entregado' || o.status === 'Cancelado')
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const delivered = closed.filter((o) => o.status === 'Entregado');
    $('[data-closed-summary]', root).textContent =
      `Cerrados en las últimas 12 horas: ${delivered.length} entregados (${money(delivered.reduce((s, o) => s + o.total, 0))}), ` +
      `${closed.length - delivered.length} cancelados`;
    $('[data-closed-list]', root).innerHTML = closed.length
      ? `<ul class="closed__list">${closed
          .map((o) => `
            <li class="closed__item${o.status === 'Cancelado' ? ' is-cancelled' : ''}" data-number="${esc(o.number)}">
              <span class="closed__number">#${esc(o.number)}</span>
              <span>${esc(o.name)}</span>
              <span>${esc(o.status)}</span>
              <span>${money(o.total)}</span>
              <button type="button" class="link-btn" data-move="Listo">Reabrir</button>
            </li>`)
          .join('')}</ul>`
      : '<p class="muted">Todavía no hay pedidos cerrados.</p>';

    renderOpen();
    renderSync();
  }

  function renderOpen() {
    if (!root) return;
    $('[data-toggle-open]', root).setAttribute('aria-pressed', String(state.ordersOpen));
    $('[data-open-label]', root).textContent = state.ordersOpen ? 'Tomando pedidos' : 'Pedidos pausados';
    $('[data-paused-note]', root).hidden = state.ordersOpen;
  }

  function renderSync() {
    if (!root) return;
    const el = $('[data-sync]', root);
    if (!state.lastSync) return;
    const s = Math.round((Date.now() - state.lastSync) / 1000);
    el.textContent = `Actualizado ${s < 5 ? 'recién' : `hace ${s} s`}. Se actualiza solo cada ${POLL_MS / 1000} s.`;
  }

  /** Cantidad de pedidos nuevos en la pestaña del panel y en el título */
  function renderBadge() {
    const n = state.orders.filter((o) => o.status === 'Nuevo').length;
    A.app.setBadge('pedidos', n);
    document.title = `${n ? `(${n}) ` : ''}Panel | El Galpón`;
  }

  /* ---------------------------------------------------------------- Sonido */
  let audioCtx = null;

  function enableSound() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      audioCtx.resume();
      state.soundOn = true;
    } catch (_) {
      state.soundOn = false;
    }
    if (!root) return;
    const btn = $('[data-toggle-sound]', root);
    btn.setAttribute('aria-pressed', String(state.soundOn));
    btn.textContent = state.soundOn ? 'Sonido activado' : 'Activar sonido';
  }

  /* Dos tonos cortos, tipo timbre de mostrador */
  function ding() {
    if (!state.soundOn || !audioCtx) return;
    [0, 0.22].forEach((delay, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = i ? 1320 : 990;
      const t = audioCtx.currentTime + delay;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  /* ------------------------------------------------------------- Datos */
  async function load() {
    if (state.busy) return;
    state.busy = true;
    try {
      const res = await A.client.rpc('kitchen_orders');
      state.serverOffset = res.now ? new Date(res.now).getTime() - Date.now() : 0;
      state.orders = res.orders || [];
      state.ordersOpen = res.ordersOpen !== false;
      state.lastSync = Date.now();

      const fresh = state.orders.filter((o) => o.status === 'Nuevo' && state.known && !state.known.has(o.number));
      state.known = new Set(state.orders.map((o) => o.number));
      if (fresh.length) {
        ding();
        A.ui.toast(fresh.length === 1 ? `Entró el pedido #${fresh[0].number}` : `Entraron ${fresh.length} pedidos nuevos`);
      }
      A.app.alert('');
      render();
      renderBadge();
    } catch (err) {
      if (err.code === 'auth') return A.app.sessionLost();
      A.app.alert(state.lastSync
        ? `Sin conexión desde hace un rato. Reintentamos solos. (${err.message})`
        : `${err.message} Reintentamos en unos segundos.`);
    } finally {
      state.busy = false;
    }
  }

  async function move(number, status) {
    const order = state.orders.find((o) => o.number === number);
    if (!order) return;
    const before = order.status;
    order.status = status; // se ve al instante; si falla, vuelve atrás
    render();
    renderBadge();
    try {
      await A.client.rpc('set_order_status', { p_number: number, p_status: status });
    } catch (err) {
      order.status = before;
      render();
      renderBadge();
      A.ui.fail(err);
    }
  }

  async function toggleOpen(btn) {
    const next = !state.ordersOpen;
    btn.disabled = true;
    try {
      const res = await A.client.rpc('set_orders_open', { p_open: next });
      state.ordersOpen = res.ordersOpen;
      renderOpen();
      A.ui.toast(next ? 'Volviste a tomar pedidos.' : 'Pausaste los pedidos. La página avisa que no se puede pedir.');
    } catch (err) {
      A.ui.fail(err);
    } finally {
      btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------- Vista */
  A.views = A.views || {};
  A.views.pedidos = {
    init(el) {
      root = el;
      root.innerHTML = shellTemplate();

      root.addEventListener('click', (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        if ('toggleOpen' in t.dataset) return toggleOpen(t);
        if ('toggleSound' in t.dataset) return enableSound();
        if ('refresh' in t.dataset) return load();

        const holder = t.closest('[data-number]');
        if (!holder) return;
        if ('cancel' in t.dataset) {
          if (A.ui.confirmTap(t)) move(holder.dataset.number, 'Cancelado');
          return;
        }
        if (t.dataset.move) move(holder.dataset.number, t.dataset.move);
      });

      /* "hace X min" sin pedir nada a la base (salvo que haya una confirmación pendiente) */
      setInterval(() => {
        if (state.lastSync && !root.querySelector('[data-armed="yes"]')) render();
      }, 30000);
      setInterval(renderSync, 5000);
    },

    /** Arranca la consulta periódica (aunque el panel esté en otra sección) */
    start({ sound } = {}) {
      if (sound) enableSound();
      this.stop();
      load();
      state.timer = setInterval(load, POLL_MS);
    },

    stop() {
      clearInterval(state.timer);
      state.timer = null;
      state.orders = [];
      state.known = null;
      state.lastSync = null;
    },

    show() {
      render();
    },

    /** Para que Ajustes muestre el mismo estado del interruptor */
    setOrdersOpen(open) {
      state.ordersOpen = open;
      renderOpen();
    },
  };
})(window.Galpon);
