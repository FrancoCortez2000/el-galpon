/* =============================================================================
   SEGUIMIENTO DEL PEDIDO
   -----------------------------------------------------------------------------
   Después de pedir, aparece un ícono chico en el header con el número y el
   estado del pedido. Tocándolo se ve el detalle.

     · Se guarda en el navegador (número + teléfono), así sigue ahí si el
       cliente cierra la página y vuelve.
     · Consulta la base cada 30 segundos mientras la página está a la vista.
       La base pide número Y teléfono: nadie puede ver un pedido ajeno.
     · Cuando el pedido se entrega o se cancela deja de consultar, y el ícono
       se va solo una hora después (o antes, con "Dejar de seguir").
     · En modo demo no hay base: el estado sale del tiempo desde que se hizo
       el pedido (recibido → en preparación → en camino → entregado en un
       minuto) y se recalcula cada 3 segundos y al recargar la página.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const { $, esc } = G.dom;
  const STORAGE_KEY = 'galpon:tracking:v1';
  const POLL_MS = 30000;
  const KEEP_FINAL_MS = 60 * 60 * 1000; // el ícono queda 1 h después de entregado
  const MAX_AGE_MS = 48 * 60 * 60 * 1000; // la base solo responde pedidos de 48 h
  const FINAL = ['Entregado', 'Cancelado'];

  /* Demo: el estado sale del tiempo desde que se hizo el pedido, así sigue
     bien aunque se recargue la página. [desde (ms), estado], de mayor a menor. */
  const DEMO_STEPS = [[60000, 'Entregado'], [35000, 'Listo'], [15000, 'En preparación']];
  const DEMO_POLL_MS = 3000;

  function demoStatus(elapsedMs) {
    const step = DEMO_STEPS.find(([from]) => elapsedMs >= from);
    return step ? step[1] : 'Nuevo';
  }

  let order = null;
  let timer = null;
  let root, btn, pop;

  /* ------------------------------------------------------- Textos por estado */
  function steps(mode) {
    return [
      { status: 'Nuevo', label: 'Recibido' },
      { status: 'En preparación', label: 'En preparación' },
      { status: 'Listo', label: mode === 'delivery' ? 'En camino' : 'Listo para retirar' },
      { status: 'Entregado', label: mode === 'delivery' ? 'Entregado' : 'Retirado' },
    ];
  }

  function labelOf(o) {
    if (o.status === 'Cancelado') return 'Cancelado';
    const step = steps(o.mode).find((s) => s.status === o.status);
    return step ? step.label : 'Recibido';
  }

  function messageOf(o) {
    switch (o.status) {
      case 'En preparación': return 'Lo estamos preparando.';
      case 'Listo': return o.mode === 'delivery' ? 'Ya salió para tu casa.' : 'Ya podés pasar a buscarlo.';
      case 'Entregado': return '¡Que lo disfrutes!';
      case 'Cancelado': return 'El pedido se canceló. Si fue un error, escribinos por WhatsApp.';
      default: return 'Recibimos tu pedido. En un ratito empezamos a prepararlo.';
    }
  }

  /* --------------------------------------------------------------- Estado */
  const save = () => G.storage.set(STORAGE_KEY, order);

  function clear() {
    order = null;
    G.storage.remove(STORAGE_KEY);
    stopPolling();
    render();
  }

  function expired(o, now = Date.now()) {
    if (!o || !o.number) return true;
    if (now - o.createdAt > MAX_AGE_MS) return true;
    return Boolean(o.finalAt && now - o.finalAt > KEEP_FINAL_MS);
  }

  /**
   * Pedido guardado → pedido a seguir mostrando, o null si ya no corresponde.
   * Un pedido demo vuelve con el estado que le toca por el tiempo transcurrido.
   * No toca la página ni el almacenamiento (se prueba en tests/tracker.test.js).
   */
  function restore(saved, { now = Date.now(), apiEnabled = G.api.enabled() } = {}) {
    if (!saved || !saved.number) return null;
    /* Un pedido real sin base para consultarlo quedaría trabado */
    if (!saved.demo && !apiEnabled) return null;
    let o = saved;
    if (saved.demo) {
      const status = demoStatus(now - saved.createdAt);
      const deliveredAt = saved.createdAt + DEMO_STEPS[0][0];
      o = { ...saved, status, finalAt: saved.finalAt || (FINAL.includes(status) ? deliveredAt : null) };
    }
    return expired(o, now) ? null : o;
  }

  /* --------------------------------------------------------------- Vista */
  function render() {
    if (!root) return;
    root.hidden = !order;
    if (!order) {
      closePop();
      return;
    }
    const label = labelOf(order);
    root.dataset.status = G.text.slug(order.status);
    $('[data-tracker-label]', root).innerHTML = `<span>#${esc(order.number)}</span> ${esc(label)}`;
    btn.setAttribute('aria-label', `Tu pedido #${order.number}: ${label}. Ver detalle`);

    const list = steps(order.mode);
    const current = list.findIndex((s) => s.status === order.status);
    const updated = order.checkedAt ? new Date(order.checkedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
    pop.innerHTML = `
      <p class="tracker__title">Pedido <strong>#${esc(order.number)}</strong></p>
      <p class="tracker__status">${esc(label)}</p>
      <p class="tracker__msg">${esc(messageOf(order))}</p>
      ${order.status === 'Cancelado' ? '' : `
      <ol class="tracker__steps">
        ${list.map((s, i) => `<li class="${i < current ? 'is-done' : i === current ? 'is-current' : ''}"${i === current ? ' aria-current="step"' : ''}>${esc(s.label)}</li>`).join('')}
      </ol>`}
      <p class="tracker__meta">${order.demo ? 'Es una demo: el estado avanza solo.' : `${updated ? `Actualizado a las ${updated}. ` : ''}Se actualiza solo.`}</p>
      <div class="tracker__actions">
        ${order.demo ? '' : `<a class="link" href="${esc(G.whatsapp.url(`Hola, consulto por mi pedido #${order.number}`))}" target="_blank" rel="noopener">Consultar por WhatsApp</a>`}
        <button type="button" class="tracker__stop" data-tracker-stop>Dejar de seguir</button>
      </div>`;
  }

  function openPop() {
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    root.classList.remove('is-changed');
  }

  function closePop() {
    if (!pop) return;
    pop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  /* ------------------------------------------------------------ Consultas */
  /** Aplica el estado nuevo: guarda, redibuja y avisa si cambió */
  function applyStatus(status, mode) {
    const changed = status !== order.status;
    order.status = status;
    order.mode = mode || order.mode;
    order.checkedAt = Date.now();
    if (FINAL.includes(order.status) && !order.finalAt) order.finalAt = Date.now();
    save();
    render();
    if (changed) {
      root.classList.add('is-changed');
      G.ui.toast(`Tu pedido #${order.number}: ${labelOf(order)}`, { always: true });
    }
    if (FINAL.includes(order.status)) stopPolling();
  }

  async function check() {
    if (!order) return;
    if (order.demo) {
      applyStatus(demoStatus(Date.now() - order.createdAt));
      return;
    }
    if (!G.api.enabled()) return;
    try {
      const res = await G.api.orderStatus(order.number, order.phone);
      applyStatus(res.status, res.mode);
    } catch (err) {
      /* Si la base ya no lo encuentra (borrado o vencido), dejamos de seguirlo.
         Si es un problema de conexión, reintenta en la próxima vuelta. */
      if (err.code === 'not_found') clear();
    }
  }

  function startPolling() {
    stopPolling();
    if (!order || FINAL.includes(order.status)) return;
    timer = setInterval(() => {
      if (document.visibilityState === 'visible') check();
    }, order.demo ? DEMO_POLL_MS : POLL_MS);
  }

  function stopPolling() {
    clearInterval(timer);
    timer = null;
  }

  /* ---------------------------------------------------------------- API */
  G.tracker = {
    demoStatus,
    restore,

    init() {
      root = $('[data-tracker]');
      if (!root) return;
      btn = $('[data-tracker-toggle]', root);
      pop = $('[data-tracker-pop]', root);

      btn.addEventListener('click', () => (pop.hidden ? openPop() : closePop()));
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-tracker-stop]')) clear();
      });
      document.addEventListener('click', (e) => {
        if (!pop.hidden && !root.contains(e.target)) closePop();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !pop.hidden) {
          closePop();
          btn.focus();
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && timer) check();
      });
      /* "Ver el seguimiento" desde la comanda. Se abre después de que el clic
         termine de propagarse (si no, el cierre por clic afuera lo cerraría). */
      document.addEventListener('galpon:show-tracker', (e) => {
        setTimeout(() => {
          /* Si lo había dejado de seguir, se vuelve a seguir desde la hora del pedido */
          if (!order && G.config.demo && e.detail) G.tracker.startDemo(e.detail);
          if (!order) return;
          openPop();
          btn.focus();
        }, 0);
      });

      const saved = G.storage.get(STORAGE_KEY, null);
      order = restore(saved);
      if (!order) {
        if (saved) G.storage.remove(STORAGE_KEY);
        return;
      }
      save();
      render();
      if (!FINAL.includes(order.status)) {
        check();
        startPolling();
      }
    },

    /** Empieza a seguir un pedido recién registrado (reemplaza al anterior) */
    start({ number, phone, mode }) {
      order = { number, phone, mode, status: 'Nuevo', createdAt: Date.now(), checkedAt: Date.now(), finalAt: null };
      save();
      render();
      startPolling();
    },

    /** Demo: sigue un pedido que no existe; el estado avanza solo por tiempo */
    startDemo({ number, mode, createdAt = Date.now() }) {
      const status = demoStatus(Date.now() - createdAt);
      order = { number, phone: '', mode, status, createdAt, checkedAt: Date.now(), finalAt: FINAL.includes(status) ? Date.now() : null, demo: true };
      save();
      render();
      startPolling();
    },
  };
})(window.Galpon);
