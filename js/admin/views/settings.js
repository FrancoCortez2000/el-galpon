/* =============================================================================
   PANEL › AJUSTES
   -----------------------------------------------------------------------------
   Datos del local que se ven en la página: pedidos abiertos o pausados, aviso,
   WhatsApp, demoras, envío gratis, alias, dirección, Instagram y horarios.
   Abajo, el cambio de clave del usuario. Solo rol admin.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { esc } = A.ui;
  const { $, $$ } = G.dom;

  const DAYS = [
    [1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'],
    [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo'],
  ];

  let root = null;
  let settings = null;

  /* ------------------------------------------------------------ Plantillas */
  function field({ id, label, value = '', hint = '', type = 'text', placeholder = '', inputmode = '', optional = false, maxlength = '' }) {
    return `
      <div class="field">
        <label class="field__label" for="st-${id}">${label}${optional ? ' <span class="field__optional">(opcional)</span>' : ''}</label>
        ${hint ? `<p class="field__hint" id="st-${id}-hint">${hint}</p>` : ''}
        <input id="st-${id}" name="${id}" type="${type}" value="${esc(value ?? '')}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${inputmode ? ` inputmode="${inputmode}"` : ''}${maxlength ? ` maxlength="${maxlength}"` : ''}${hint ? ` aria-describedby="st-${id}-hint"` : ''}>
      </div>`;
  }

  function shiftTemplate([open, close] = ['', '']) {
    return `
      <div class="shift" data-shift>
        <label><span class="visually-hidden">Abre</span><input type="time" name="open" value="${esc(open)}" required></label>
        <span aria-hidden="true">a</span>
        <label><span class="visually-hidden">Cierra</span><input type="time" name="close" value="${esc(close)}" required></label>
        <button type="button" class="icon-btn" data-remove-shift aria-label="Quitar este turno">×</button>
      </div>`;
  }

  function dayTemplate([day, name], shifts) {
    return `
      <div class="day" data-day="${day}">
        <p class="day__name">${name}</p>
        <div class="day__shifts" data-shifts>
          ${shifts.length ? shifts.map(shiftTemplate).join('') : '<p class="muted day__closed">Cerrado</p>'}
        </div>
        <button type="button" class="link-btn" data-add-shift>Agregar turno</button>
      </div>`;
  }

  function formTemplate(s) {
    const schedule = s.schedule || {};
    return `
      <form class="settings" data-settings novalidate>
        <p class="form-error" data-form-error role="alert" hidden></p>

        <section class="settings__group">
          <h2>Pedidos</h2>
          <label class="check check--big">
            <input type="checkbox" name="ordersOpen"${s.ordersOpen ? ' checked' : ''}>
            <span>Tomando pedidos <small>Destildalo para pausar la página (también se puede desde Pedidos).</small></span>
          </label>
          ${field({ id: 'notice', label: 'Aviso arriba de la página', value: s.notice, optional: true, maxlength: 200, hint: 'Ej: Hoy por la lluvia demoramos un poco más. Vacío = sin aviso.' })}
        </section>

        <section class="settings__group">
          <h2>Contacto</h2>
          ${field({ id: 'whatsapp', label: 'WhatsApp que recibe los pedidos', value: s.whatsapp, inputmode: 'numeric', hint: '54 + 9 + característica sin 0 + número sin 15. Ej: (0341) 15 555-1234 se escribe 5493415551234.' })}
          ${field({ id: 'instagram', label: 'Instagram', value: s.instagram, optional: true, placeholder: 'elgalpon.burgers' })}
          ${field({ id: 'street', label: 'Dirección del local', value: s.address && s.address.street })}
          ${field({ id: 'city', label: 'Ciudad', value: s.address && s.address.city })}
          ${field({ id: 'mapsUrl', label: 'Link de Google Maps', value: s.address && s.address.mapsUrl, optional: true, hint: 'En Google Maps: buscá el local, tocá Compartir y copiá el link.' })}
        </section>

        <section class="settings__group">
          <h2>Delivery y retiro</h2>
          ${field({ id: 'deliveryEta', label: 'Demora del delivery', value: s.deliveryEta, placeholder: '35 a 45 min' })}
          ${field({ id: 'pickupEta', label: 'Demora para retirar', value: s.pickupEta, placeholder: '20 min' })}
          ${field({ id: 'freeFrom', label: 'Envío gratis desde', value: s.freeFrom, inputmode: 'numeric', optional: true, hint: 'Monto del pedido desde el que no se cobra envío. Vacío = siempre se cobra.' })}
          <p class="field__hint">Los barrios y sus costos están en <a href="#zonas">Zonas de delivery</a>.</p>
        </section>

        <section class="settings__group">
          <h2>Transferencias</h2>
          ${field({ id: 'alias', label: 'Alias', value: s.alias, optional: true, hint: 'Se muestra a quien paga con transferencia o Mercado Pago.' })}
          ${field({ id: 'holder', label: 'Titular de la cuenta', value: s.holder, optional: true, hint: 'Para que el cliente confirme que transfiere a la cuenta correcta.' })}
        </section>

        <section class="settings__group settings__group--wide">
          <h2>Horarios</h2>
          <p class="field__hint">Si cierra después de medianoche, poné la hora real (ej. 19:30 a 01:00). Un día sin turnos figura como cerrado.</p>
          <div class="days">${DAYS.map((d) => dayTemplate(d, schedule[d[0]] || [])).join('')}</div>
        </section>

        <div class="settings__save">
          <button type="submit" class="btn btn--primary">Guardar ajustes</button>
        </div>
      </form>

      <form class="settings settings--account" data-password novalidate>
        <section class="settings__group">
          <h2>Tu clave</h2>
          <p class="form-error" data-password-error role="alert" hidden></p>
          <div class="field">
            <label class="field__label" for="pw-new">Clave nueva</label>
            <p class="field__hint" id="pw-new-hint">Al menos 8 caracteres.</p>
            <input id="pw-new" name="password" type="password" autocomplete="new-password" aria-describedby="pw-new-hint">
          </div>
          <div class="field">
            <label class="field__label" for="pw-repeat">Repetí la clave nueva</label>
            <input id="pw-repeat" name="repeat" type="password" autocomplete="new-password">
          </div>
          <button type="submit" class="btn btn--ghost">Cambiar mi clave</button>
        </section>
      </form>`;
  }

  /* -------------------------------------------------------------- Guardar */
  function collect(form) {
    const F = form.elements;
    const schedule = {};
    $$('[data-day]', form).forEach((dayEl) => {
      schedule[dayEl.dataset.day] = $$('[data-shift]', dayEl).map((s) => [
        s.querySelector('[name="open"]').value,
        s.querySelector('[name="close"]').value,
      ]);
    });
    return {
      ordersOpen: F.ordersOpen.checked,
      notice: F.notice.value,
      whatsapp: F.whatsapp.value,
      instagram: F.instagram.value,
      address: { street: F.street.value, city: F.city.value, mapsUrl: F.mapsUrl.value.trim() },
      deliveryEta: F.deliveryEta.value,
      pickupEta: F.pickupEta.value,
      freeFrom: F.freeFrom.value.replace(/[$\s.]/g, ''),
      alias: F.alias.value,
      holder: F.holder.value,
      schedule,
    };
  }

  function validate(data) {
    if (data.whatsapp.replace(/\D/g, '').length < 10) return 'Revisá el WhatsApp: tiene que tener entre 10 y 15 números.';
    if (data.freeFrom && !/^\d{1,7}$/.test(data.freeFrom)) return '"Envío gratis desde" tiene que ser un número sin puntos, o quedar vacío.';
    if (data.address.mapsUrl && !/^https:\/\//.test(data.address.mapsUrl)) return 'El link del mapa tiene que empezar con https://';
    const incomplete = Object.values(data.schedule).some((shifts) => shifts.some(([o, c]) => !o || !c));
    if (incomplete) return 'Revisá los horarios: cada turno necesita hora de apertura y de cierre.';
    return '';
  }

  function showError(form, selector, message) {
    const box = $(selector, form);
    box.textContent = message;
    box.hidden = !message;
    if (message) box.scrollIntoView({ block: 'center' });
  }

  async function load() {
    try {
      settings = await A.client.rpc('admin_settings');
      root.querySelector('[data-settings-body]').innerHTML = formTemplate(settings);
    } catch (err) {
      A.ui.fail(err);
    }
  }

  /* ------------------------------------------------------------- Vista */
  A.views = A.views || {};
  A.views.ajustes = {
    init(el) {
      root = el;
      root.innerHTML = `
        <div class="view-head"><h1 class="view-title">Ajustes</h1></div>
        <p class="view-intro">Todo lo de esta sección se ve en la página apenas tocás Guardar.</p>
        <div data-settings-body><p class="muted">Cargando…</p></div>`;

      root.addEventListener('click', (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        if ('addShift' in t.dataset) {
          const box = t.closest('[data-day]').querySelector('[data-shifts]');
          const closed = box.querySelector('.day__closed');
          if (closed) closed.remove();
          box.insertAdjacentHTML('beforeend', shiftTemplate());
          box.lastElementChild.querySelector('input').focus();
        } else if ('removeShift' in t.dataset) {
          const box = t.closest('[data-shifts]');
          t.closest('[data-shift]').remove();
          if (!box.children.length) box.innerHTML = '<p class="muted day__closed">Cerrado</p>';
        }
      });

      root.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const btn = form.querySelector('[type="submit"]');

        if (form.matches('[data-settings]')) {
          const data = collect(form);
          const problem = validate(data);
          showError(form, '[data-form-error]', problem);
          if (problem) return;
          await A.ui.busy(btn, async () => {
            try {
              settings = await A.client.rpc('admin_save_settings', { p: data });
              A.views.pedidos.setOrdersOpen(settings.ordersOpen);
              A.ui.toast('Ajustes guardados.');
            } catch (err) {
              showError(form, '[data-form-error]', err.message);
            }
          });
        } else if (form.matches('[data-password]')) {
          const pw = form.elements.password.value;
          let problem = '';
          if (pw.length < 8) problem = 'La clave tiene que tener al menos 8 caracteres.';
          else if (pw !== form.elements.repeat.value) problem = 'Las dos claves no coinciden.';
          showError(form, '[data-password-error]', problem);
          if (problem) return;
          await A.ui.busy(btn, async () => {
            try {
              await A.client.changePassword(pw);
              form.reset();
              A.ui.toast('Cambiaste tu clave. Usala la próxima vez que entres.');
            } catch (err) {
              showError(form, '[data-password-error]', err.message);
            }
          });
        }
      });
    },

    show() {
      load();
    },
  };
})(window.Galpon);
