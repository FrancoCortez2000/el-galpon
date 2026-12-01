/* =============================================================================
   COMANDA (panel "Tu pedido")
   -----------------------------------------------------------------------------
   Tiene tres vistas dentro del mismo panel:
     cart     → lista del pedido, delivery (con barrio) o retiro, totales
     details  → nombre, teléfono, dirección, pago y aclaraciones
     sent     → número de pedido y confirmación de que se abrió WhatsApp
                (en modo demo: el mensaje que le llegaría al local)

   Al enviar:
     1. Se arma el mensaje con un número de pedido y se abre WhatsApp
        (link real, para que ningún navegador lo bloquee).
     2. En paralelo, el pedido se registra en la base (si está
        conectada) y aparece en el panel, en Pedidos.
   En modo demo (G.config.demo) no se abre WhatsApp ni se registra nada:
   se muestra el mensaje, arranca el seguimiento simulado y el carrito
   queda vacío para el próximo pedido.

   En escritorio el panel queda fijo al costado del menú; en celulares se
   abre como hoja desde abajo (eso lo maneja js/modules/ui.js).
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const { esc } = G.dom;
  const money = (n) => G.format.money(n);
  const CUSTOMER_KEY = 'galpon:customer:v1';
  const NO_ZONE = '__fuera';

  /* Datos del cliente: se recuerdan para el próximo pedido */
  const customer = Object.assign(
    { mode: 'delivery', zone: '', name: '', phone: '', address: '', reference: '', payment: G.config.payments[0].id, cashAmount: '', notes: '' },
    G.storage.get(CUSTOMER_KEY, {})
  );
  /* Las aclaraciones son de cada pedido, no se recuerdan */
  customer.notes = '';

  let view = 'cart';
  let viewEl = null;
  /* Último pedido enviado (para la vista "sent") */
  let lastOrder = null;

  const saveCustomer = () => {
    const { notes, ...rest } = customer;
    G.storage.set(CUSTOMER_KEY, rest);
  };

  const currentTotals = (snap = G.cart.snapshot()) => G.pricing.totals(snap.subtotal, customer.mode, customer.zone);
  const paymentOf = (id) => G.config.payments.find((p) => p.id === id) || null;
  const plural = (n) => `${n} ${n === 1 ? 'producto' : 'productos'}`;

  /** Número corto para identificar el pedido en la cocina y en el chat */
  function newOrderNumber() {
    const abc = 'ACDFGHJKMNPQRTUVWXY34679'; // sin letras que se confunden (0/O, 1/I…)
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => abc[b % abc.length]).join('');
  }

  /* --------------------------------------------------------------- Partes */
  function pausedNotice() {
    return `<p class="notice notice--paused" data-paused${G.config.ordersOpen ? ' hidden' : ''}>
      Pausamos los pedidos por un rato. Podés dejar tu pedido armado y enviarlo cuando volvamos.
    </p>`;
  }

  function modeTemplate() {
    const opt = (value, title, eta) => `
      <label class="mode">
        <input type="radio" name="mode" value="${value}"${customer.mode === value ? ' checked' : ''}>
        <span><strong>${title}</strong><small>${esc(eta)}</small></span>
      </label>`;
    return `
      <fieldset class="order__modes">
        <legend class="order__label">¿Cómo lo recibís?</legend>
        ${opt('delivery', 'Delivery', G.config.delivery.eta)}
        ${opt('pickup', 'Retiro en el local', G.config.pickup.eta)}
      </fieldset>`;
  }

  function zoneTemplate() {
    if (customer.mode !== 'delivery') return '';
    const zones = G.catalog.zones();
    const options = zones
      .map((z) => `<option value="${esc(z.id)}"${customer.zone === z.id ? ' selected' : ''}>${esc(z.name)} (envío ${money(z.fee)})</option>`)
      .join('');
    const outside = customer.zone === NO_ZONE;
    return `
      <div class="field order__zone" data-field="zone">
        <label class="field__label" for="f-zone">¿A qué barrio lo llevamos?</label>
        <select id="f-zone" name="zone" aria-describedby="e-zone">
          <option value=""${customer.zone ? '' : ' selected'}>Elegí tu barrio</option>
          ${options}
          <option value="${NO_ZONE}"${outside ? ' selected' : ''}>Mi barrio no está en la lista</option>
        </select>
        <p class="field__hint"${outside ? '' : ' hidden'}>Todavía no llegamos a ese barrio. Podés elegir retiro en el local.</p>
        <p class="field__error" id="e-zone" hidden></p>
      </div>`;
  }

  function lineTemplate(line) {
    const key = esc(line.key);
    return `
      <li class="order-line" data-key="${key}">
        <div class="stepper" role="group" aria-label="Cantidad de ${esc(line.name)}">
          <button type="button" class="stepper__btn" data-dec="${key}" aria-label="${line.qty === 1 ? 'Quitar' : 'Uno menos de'} ${esc(line.name)}">−</button>
          <span class="stepper__qty">${line.qty}</span>
          <button type="button" class="stepper__btn" data-inc="${key}" aria-label="Uno más de ${esc(line.name)}">+</button>
        </div>
        <div class="order-line__name">
          ${esc(line.product.name)}
          ${line.variant && line.product.variants.length > 1 ? `<span>${esc(line.variant.name)}</span>` : ''}
          ${line.extraItems.length ? `<span class="order-line__extras">+ ${esc(line.extraItems.map((x) => x.name).join(', '))}</span>` : ''}
        </div>
        <div class="order-line__total">${money(line.total)}</div>
      </li>`;
  }

  function totalsTemplate(totals) {
    const delivery = customer.mode === 'delivery';
    let fee = '';
    if (delivery) {
      const value = totals.isFree ? 'Gratis' : totals.feePending ? 'Elegí tu barrio' : money(totals.deliveryFee);
      fee = `<div><dt>Envío</dt><dd>${value}</dd></div>`;
    }
    return `
      <dl class="totals" data-totals>
        <div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div>
        ${fee}
        <div class="totals__grand"><dt>Total</dt><dd>${money(totals.total)}</dd></div>
      </dl>
      ${totals.missingForFree > 0 ? `<p class="order__hint">Te faltan ${money(totals.missingForFree)} para el envío gratis.</p>` : ''}`;
  }

  /** Datos para transferir (alias + botón copiar) */
  function transferTemplate(total) {
    const { alias, holder } = G.config.transfer;
    if (!alias) return '';
    return `
      <div class="transfer">
        <p>Transferí <strong data-transfer-total>${money(total)}</strong> a este alias:</p>
        <p class="transfer__row">
          <span class="transfer__alias" data-alias>${esc(alias)}</span>
          <button type="button" class="transfer__copy" data-copy-alias>Copiar alias</button>
        </p>
        <p class="transfer__note">${G.config.demo
          ? 'Es un alias de ejemplo: no transfieras.'
          : `${holder ? `A nombre de ${esc(holder)}. ` : ''}Después mandanos el comprobante por WhatsApp.`}</p>
      </div>`;
  }

  /* ---------------------------------------------------------------- Vistas */
  function cartView(snap) {
    if (!snap.count) {
      return `
        <div class="order__view">
          <div class="order__empty">
            <p><strong>Todavía no agregaste nada.</strong></p>
            <p>Elegí del menú y lo vas a ver anotado acá.</p>
          </div>
        </div>`;
    }
    const totals = currentTotals(snap);
    return `
      <div class="order__view">
        <div class="order__scroll">
          <ul class="order-lines">${snap.lines.map(lineTemplate).join('')}</ul>
          ${modeTemplate()}
          ${zoneTemplate()}
        </div>
        <div class="order__foot">
          ${pausedNotice()}
          ${totalsTemplate(totals)}
          <button type="button" class="btn btn--primary btn--block" data-next${G.config.ordersOpen ? '' : ' disabled'}>Continuar con mis datos</button>
        </div>
      </div>`;
  }

  function field({ id, label, type = 'text', value = '', autocomplete = '', placeholder = '', required = false, hint = '', inputmode = '' }) {
    const control = type === 'textarea'
      ? `<textarea id="f-${id}" name="${id}" rows="2" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
      : `<input id="f-${id}" name="${id}" type="${type}" value="${esc(value)}"` +
        `${autocomplete ? ` autocomplete="${autocomplete}"` : ''}${inputmode ? ` inputmode="${inputmode}"` : ''}` +
        `${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${required ? ' required aria-required="true"' : ''}` +
        ` aria-describedby="e-${id}${hint ? ` h-${id}` : ''}">`;
    return `
      <div class="field" data-field="${id}">
        <label class="field__label" for="f-${id}">${label}${required ? '' : ' <span class="field__optional">(opcional)</span>'}</label>
        ${hint ? `<p class="field__hint" id="h-${id}">${hint}</p>` : ''}
        ${control}
        <p class="field__error" id="e-${id}" hidden></p>
      </div>`;
  }

  function summaryText(snap) {
    const zone = G.catalog.zone(customer.zone);
    const how = customer.mode === 'delivery' ? `delivery${zone ? ` a ${zone.name}` : ''}` : 'retiro en el local';
    return `<span>${plural(snap.count)}, ${esc(how)}</span><strong>${money(currentTotals(snap).total)}</strong>`;
  }

  function detailsView(snap) {
    const delivery = customer.mode === 'delivery';
    const status = G.hours.status();
    const payment = paymentOf(customer.payment);
    const total = currentTotals(snap).total;

    const payments = G.config.payments
      .map((p) => `
        <label class="choice">
          <input type="radio" name="payment" value="${esc(p.id)}"${customer.payment === p.id ? ' checked' : ''}>
          <span>${esc(p.label)}</span>
        </label>`)
      .join('');

    return `
      <form class="order__view" data-form novalidate>
        <div class="order__scroll">
          <button type="button" class="order__back" data-back>Volver al pedido</button>
          ${status.open ? '' : `<p class="notice">Ahora estamos cerrados. Podés mandar el pedido igual y te lo confirmamos cuando abramos.</p>`}

          ${field({ id: 'name', label: 'Tu nombre', value: customer.name, autocomplete: 'name', required: true })}
          ${field({ id: 'phone', label: 'Teléfono', type: 'tel', value: customer.phone, autocomplete: 'tel', inputmode: 'tel', placeholder: 'Ej: 341 555 1234', required: true, hint: 'Por si tenemos que avisarte algo del pedido.' })}
          ${delivery ? field({ id: 'address', label: 'Dirección', value: customer.address, autocomplete: 'street-address', placeholder: 'Calle y número', required: true }) : ''}
          ${delivery ? field({ id: 'reference', label: 'Piso, depto o referencia', value: customer.reference, placeholder: 'Ej: 3° B, timbre no anda' }) : ''}

          <fieldset class="field">
            <legend class="field__label">¿Cómo pagás?</legend>
            <div class="choices">${payments}</div>
          </fieldset>
          ${payment && payment.askChange ? field({ id: 'cashAmount', label: '¿Con cuánto pagás?', value: customer.cashAmount, inputmode: 'numeric', placeholder: 'Para llevarte el cambio' }) : ''}
          ${payment && payment.showAlias ? transferTemplate(total) : ''}

          ${field({ id: 'notes', label: 'Aclaraciones', type: 'textarea', value: customer.notes, placeholder: 'Ej: la Clásica sin tomate' })}
        </div>

        <div class="order__foot">
          ${pausedNotice()}
          <p class="order__summary" data-summary>${summaryText(snap)}</p>
          ${G.config.demo ? demoSendTemplate() : whatsappSendTemplate()}
        </div>
      </form>`;
  }

  /* Demo: un botón (no un link), así ningún clic puede abrir WhatsApp */
  function demoSendTemplate() {
    return `
          <button type="submit" class="btn btn--whatsapp btn--block" data-send${G.config.ordersOpen ? '' : ' disabled'}>Enviar pedido</button>
          <p class="order__fine">Es una demo: en vez de abrir WhatsApp te mostramos el mensaje que recibiría el local.</p>`;
  }

  function whatsappSendTemplate() {
    return `
          <!-- Link real (no window.open): funciona aunque el navegador bloquee ventanas emergentes.
               El href definitivo se arma al hacer clic, después de validar. -->
          <a class="btn btn--whatsapp btn--block${G.config.ordersOpen ? '' : ' is-disabled'}" href="${esc(G.whatsapp.url(''))}" target="_blank" rel="noopener" data-send${G.config.ordersOpen ? '' : ' aria-disabled="true"'}>
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            Enviar pedido por WhatsApp
          </a>
          <p class="order__fine">Se abre WhatsApp con el pedido ya escrito: solo tocás enviar.</p>`;
  }

  /* Demo: en vez de "abrí WhatsApp", el mensaje tal cual le llegaría al local */
  function demoSentView() {
    const payment = lastOrder && paymentOf(lastOrder.paymentId);
    return `
      <div class="order__view">
        <div class="order__scroll order__sent">
          <p class="order__number">Pedido <strong>#${esc(lastOrder ? lastOrder.number : '')}</strong></p>
          <p class="order__sent-title" tabindex="-1">¡Pedido hecho!</p>
          <p>En la versión real se abre WhatsApp con este mensaje. Así le llegaría al local:</p>
          <div class="chat-preview" tabindex="0" role="region" aria-label="Mensaje del pedido">
            <p class="chat-preview__bubble">${G.whatsapp.toHtml(lastOrder ? lastOrder.message : '')}</p>
          </div>
          <p class="order__tracking-hint">En esta demo el seguimiento avanza solo, como si el local fuera cambiando el estado del pedido.</p>
          ${payment && payment.showAlias ? transferTemplate(lastOrder.total) : ''}
        </div>
        <div class="order__foot">
          <button type="button" class="btn btn--primary btn--block" data-show-tracker>Ver el seguimiento</button>
          <button type="button" class="btn btn--ghost btn--block" data-new-order>Empezar otro pedido</button>
        </div>
      </div>`;
  }

  function sentView() {
    if (G.config.demo) return demoSentView();
    const payment = lastOrder && paymentOf(lastOrder.paymentId);
    return `
      <div class="order__view">
        <div class="order__scroll order__sent">
          <p class="order__number">Pedido <strong>#${esc(lastOrder ? lastOrder.number : '')}</strong></p>
          <p class="order__sent-title" tabindex="-1">Tu pedido está listo en WhatsApp</p>
          <p>Tocá enviar en el chat y te confirmamos el pedido por ahí.</p>
          ${G.api.enabled() ? '<p class="order__tracking-hint">Podés seguir cómo va tu pedido desde el ícono de arriba, al lado de "Pedir ahora".</p>' : ''}
          ${payment && payment.showAlias ? transferTemplate(lastOrder.total) : ''}
          <p>¿No se abrió WhatsApp? Usá el botón de abajo.</p>
        </div>
        <div class="order__foot">
          <a class="btn btn--whatsapp btn--block" href="${esc(lastOrder ? lastOrder.url : G.whatsapp.url(''))}" target="_blank" rel="noopener">Abrir WhatsApp de nuevo</a>
          <button type="button" class="btn btn--ghost btn--block" data-new-order>Empezar otro pedido</button>
        </div>
      </div>`;
  }

  /* --------------------------------------------------------------- Render */
  function render(change) {
    const snap = G.cart.snapshot();
    if (view === 'details' && !snap.count) view = 'cart';

    /* Si el foco estaba en un botón + / −, lo recuperamos después de redibujar */
    const active = document.activeElement;
    const focusSelector = active && viewEl.contains(active)
      ? (active.dataset.inc && `[data-inc="${CSS.escape(active.dataset.inc)}"]`) ||
        (active.dataset.dec && `[data-dec="${CSS.escape(active.dataset.dec)}"]`)
      : null;

    viewEl.innerHTML = view === 'details' ? detailsView(snap) : view === 'sent' ? sentView() : cartView(snap);

    if (focusSelector) {
      const again = viewEl.querySelector(focusSelector);
      if (again) again.focus();
      else G.dom.$('#order-title').focus(); // la línea se borró
    }

    /* Resalta la línea recién agregada */
    if (change && change.type === 'add') {
      const line = viewEl.querySelector(`[data-key="${CSS.escape(change.key)}"]`);
      if (line) {
        line.classList.add('is-flash');
        line.scrollIntoView({ block: 'nearest' });
      }
    }
    document.dispatchEvent(new CustomEvent('galpon:order-change'));
  }

  /* En la vista de datos no redibujamos el formulario (perdería el foco y lo
     que se está escribiendo): solo actualizamos las partes que cambian. */
  function updateDetailsInPlace(snap) {
    const summary = viewEl.querySelector('[data-summary]');
    if (summary) summary.innerHTML = summaryText(snap);
    const transferTotal = viewEl.querySelector('[data-transfer-total]');
    if (transferTotal) transferTotal.textContent = money(currentTotals(snap).total);
    const paused = viewEl.querySelector('[data-paused]');
    if (paused) paused.hidden = G.config.ordersOpen;
    const send = viewEl.querySelector('[data-send]');
    if (send) {
      send.classList.toggle('is-disabled', !G.config.ordersOpen);
      if (G.config.ordersOpen) send.removeAttribute('aria-disabled');
      else send.setAttribute('aria-disabled', 'true');
    }
    document.dispatchEvent(new CustomEvent('galpon:order-change'));
  }

  function goTo(next) {
    view = next;
    render();
    /* Lleva el foco al principio de la vista nueva */
    const target = viewEl.querySelector('[data-back], .order__sent-title, input, .btn');
    const scroll = viewEl.querySelector('.order__scroll');
    if (scroll) scroll.scrollTop = 0;
    if (target && next !== 'cart') target.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------- Validación */
  function showError(name, message) {
    const fieldEl = viewEl.querySelector(`[data-field="${name}"]`);
    if (!fieldEl) return;
    const input = fieldEl.querySelector('input, textarea, select');
    const err = fieldEl.querySelector('.field__error');
    err.textContent = message;
    err.hidden = !message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function focusFirst(errors) {
    if (errors.length) viewEl.querySelector(`#f-${errors[0][0]}`).focus();
    return !errors.length;
  }

  function validateZone() {
    const errors = [];
    if (customer.mode === 'delivery') {
      if (customer.zone === NO_ZONE) errors.push(['zone', 'No hacemos delivery a ese barrio. Elegí retiro en el local.']);
      else if (!G.catalog.zone(customer.zone)) errors.push(['zone', 'Elegí tu barrio para calcular el envío.']);
    }
    showError('zone', '');
    errors.forEach(([n, msg]) => showError(n, msg));
    return focusFirst(errors);
  }

  function validateDetails() {
    const errors = [];
    if (customer.name.trim().length < 2) errors.push(['name', 'Escribí tu nombre para saber de quién es el pedido.']);
    if (customer.phone.replace(/\D/g, '').length < 8) errors.push(['phone', 'Escribí un teléfono con código de área, ej: 341 555 1234.']);
    if (customer.mode === 'delivery' && customer.address.trim().length < 4) {
      errors.push(['address', 'Necesitamos la dirección para llevarte el pedido.']);
    }
    ['name', 'phone', 'address'].forEach((n) => showError(n, ''));
    errors.forEach(([n, msg]) => showError(n, msg));
    return focusFirst(errors);
  }

  /* -------------------------------------------------------------- Enviar */
  /** Registra el pedido en la base. No bloquea: WhatsApp ya se abrió. */
  function registerOrder(payload) {
    if (!G.api.enabled()) return;
    G.api
      .createOrder(payload)
      .then((res) => {
        /* La base puede haber cambiado el número si estaba repetido */
        G.tracker.start({ number: res.number, phone: payload.phone, mode: payload.mode });
      })
      .catch((err) => {
        /* El pedido igual llega por WhatsApp; esto queda para quien revise la consola */
        console.warn('[El Galpón] No se pudo registrar el pedido en la base:', err.message);
      });
  }

  function send(link, e) {
    /* En la demo nunca se navega: el botón solo muestra el mensaje */
    if (!G.config.ordersOpen || G.config.demo) e.preventDefault();
    if (!G.config.ordersOpen) return;
    if (customer.mode === 'delivery' && !G.catalog.zone(customer.zone)) {
      /* El barrio dejó de existir (lo cambiaron en el panel): volvemos a elegirlo */
      e.preventDefault();
      goTo('cart');
      validateZone();
      return;
    }
    if (!validateDetails()) {
      e.preventDefault();
      return;
    }

    const snap = G.cart.snapshot();
    const totals = currentTotals(snap);
    const zone = customer.mode === 'delivery' ? G.catalog.zone(customer.zone) : null;
    const number = newOrderNumber();
    const payment = paymentOf(customer.payment);

    const message = G.whatsapp.buildMessage({ number, lines: snap.lines, totals, mode: customer.mode, zone, customer });

    if (G.config.demo) {
      lastOrder = { number, message, total: totals.total, paymentId: customer.payment, mode: customer.mode, createdAt: Date.now() };
      G.tracker.startDemo({ number, mode: customer.mode, createdAt: lastOrder.createdAt });
      customer.notes = '';
      goTo('sent');
      /* No hay que reenviar nada: el pedido terminó y el próximo arranca vacío */
      G.cart.clear();
      return;
    }

    /* El navegador navega con el href que tenga el link al terminar el clic */
    link.href = G.whatsapp.url(message);
    lastOrder = { number, url: link.href, total: totals.total, paymentId: customer.payment };

    registerOrder({
      number,
      name: customer.name.trim(),
      phone: customer.phone.trim(),
      mode: customer.mode,
      zone: zone ? zone.id : '',
      address: customer.address.trim(),
      reference: customer.reference.trim(),
      payment: payment ? payment.label : customer.payment,
      cashAmount: payment && payment.askChange ? customer.cashAmount.trim() : '',
      notes: customer.notes.trim(),
      lines: snap.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, extras: l.extras, qty: l.qty })),
      clientTotal: totals.total,
    });

    customer.notes = '';
    /* Cambiamos de vista después de que el clic abrió WhatsApp */
    setTimeout(() => goTo('sent'), 0);
  }

  /* --------------------------------------------------------------- Eventos */
  function bindEvents() {
    viewEl.addEventListener('click', (e) => {
      const t = e.target.closest('button, a');
      if (!t) return;

      if (t.dataset.inc) {
        const line = G.cart.snapshot().lines.find((l) => l.key === t.dataset.inc);
        G.cart.setQty(t.dataset.inc, line.qty + 1);
      } else if (t.dataset.dec) {
        const line = G.cart.snapshot().lines.find((l) => l.key === t.dataset.dec);
        G.cart.setQty(t.dataset.dec, line.qty - 1);
      } else if ('next' in t.dataset) {
        if (!validateZone()) return;
        goTo('details');
        /* Mientras completa los datos, confirmamos precios y si seguimos tomando pedidos */
        G.remote.refresh();
      } else if ('back' in t.dataset) {
        goTo('cart');
      } else if ('showTracker' in t.dataset) {
        /* Lo escuchan ui.js (cierra la hoja en celulares) y tracker.js (abre el detalle).
           Va el pedido por si el cliente lo había dejado de seguir. */
        const detail = lastOrder && { number: lastOrder.number, mode: lastOrder.mode, createdAt: lastOrder.createdAt };
        document.dispatchEvent(new CustomEvent('galpon:show-tracker', { detail }));
      } else if ('newOrder' in t.dataset) {
        G.cart.clear();
        goTo('cart');
      } else if ('copyAlias' in t.dataset) {
        const aliasEl = viewEl.querySelector('[data-alias]');
        G.copy(G.config.transfer.alias, aliasEl).then((ok) => {
          t.textContent = ok ? 'Copiado' : 'Seleccionado: copialo';
          setTimeout(() => { t.textContent = 'Copiar alias'; }, 2500);
        });
      } else if ('send' in t.dataset) {
        send(t, e);
      }
    });

    viewEl.addEventListener('change', (e) => {
      const { name, value } = e.target;
      if (name === 'mode') {
        customer.mode = value;
        saveCustomer();
        render();
        viewEl.querySelector(`input[name="mode"][value="${value}"]`).focus();
      } else if (name === 'zone') {
        customer.zone = value;
        saveCustomer();
        render();
        viewEl.querySelector('#f-zone').focus();
      } else if (name === 'payment') {
        customer.payment = value;
        saveCustomer();
        /* Mostrar u ocultar "¿Con cuánto pagás?" o el alias sin perder lo escrito */
        render();
        viewEl.querySelector(`input[name="payment"][value="${CSS.escape(value)}"]`).focus();
      }
    });

    viewEl.addEventListener('input', (e) => {
      const { name, value } = e.target;
      if (name in customer && !['mode', 'payment', 'zone'].includes(name)) {
        customer[name] = value;
        saveCustomer();
        if (e.target.getAttribute('aria-invalid') === 'true') showError(name, '');
      }
    });

    /* Enter dentro de un campo: equivale a tocar "Enviar pedido por WhatsApp" */
    viewEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const link = viewEl.querySelector('[data-send]');
      if (link) link.click();
    });
  }

  /* ---------------------------------------------------------------- API */
  G.order = {
    init({ viewContainer }) {
      viewEl = viewContainer;
      if (!viewEl) return;
      bindEvents();
      render();

      G.cart.subscribe((snap, change) => {
        if (view === 'sent' && change.type === 'add') view = 'cart';
        /* La vista "enviado" muestra el último pedido, no el carrito actual */
        else if (view === 'sent') return;
        if (view === 'details' && snap.count) {
          updateDetailsInPlace(snap);
          return;
        }
        render(change);
      });
    },

    /** Llegó una carta nueva de la base (precios, zonas, pausa…) */
    refresh() {
      if (customer.zone && customer.zone !== NO_ZONE && !G.catalog.zone(customer.zone)) customer.zone = '';
      if (!paymentOf(customer.payment)) customer.payment = G.config.payments[0].id;
      if (view === 'details') updateDetailsInPlace(G.cart.snapshot());
      else render();
    },

    /** ¿Se está mostrando la vista "enviado"? (la hoja no se cierra aunque el carrito quede vacío) */
    isSent() {
      return view === 'sent';
    },

    /** Total con el modo de entrega actual (lo usa la barra inferior en celulares) */
    currentTotal() {
      return currentTotals().total;
    },
  };
})(window.Galpon);
