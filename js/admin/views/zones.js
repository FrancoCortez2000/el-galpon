/* =============================================================================
   PANEL › ZONAS DE DELIVERY
   -----------------------------------------------------------------------------
   Barrios a los que se llega y cuánto cuesta el envío a cada uno.
   Cada cambio se guarda solo al salir del campo. Solo rol admin.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { esc } = A.ui;
  const { $ } = G.dom;

  let zones = [];
  let root = null;

  const parseFee = (v) => {
    const digits = String(v || '').replace(/[$\s.]/g, '');
    return /^\d{1,7}$/.test(digits) ? Number(digits) : null;
  };

  function rowTemplate(z) {
    return `
      <li class="zone-row${z.active ? '' : ' is-off'}" data-zone="${esc(z.id)}">
        <label class="zone-row__name">
          <span class="visually-hidden">Nombre del barrio</span>
          <input name="name" value="${esc(z.name)}" maxlength="60" data-original="${esc(z.name)}">
        </label>
        <label class="price-field">
          <span class="visually-hidden">Costo de envío a ${esc(z.name)}</span>
          <span aria-hidden="true">$</span>
          <input name="fee" inputmode="numeric" value="${z.fee}" data-original="${z.fee}">
        </label>
        <label class="check">
          <input type="checkbox" name="active"${z.active ? ' checked' : ''}>
          <span>Activo</span>
        </label>
        <div class="item-row__tools">
          <button type="button" class="icon-btn" data-move="-1" aria-label="Subir ${esc(z.name)}">↑</button>
          <button type="button" class="icon-btn" data-move="1" aria-label="Bajar ${esc(z.name)}">↓</button>
          <button type="button" class="link-btn link-btn--danger" data-delete>Borrar</button>
        </div>
      </li>`;
  }

  function render() {
    const list = $('[data-zone-list]', root);
    list.innerHTML = zones.length
      ? `<ul class="zone-list">${zones.map(rowTemplate).join('')}</ul>`
      : '<div class="empty"><p><strong>Todavía no hay barrios.</strong></p><p>Sin barrios activos, la página solo ofrece retiro en el local.</p></div>';
  }

  async function load() {
    try {
      zones = await A.client.rpc('admin_zones');
      render();
    } catch (err) {
      A.ui.fail(err);
    }
  }

  async function save(row) {
    const zone = zones.find((z) => z.id === row.dataset.zone);
    const name = row.querySelector('[name="name"]');
    const fee = row.querySelector('[name="fee"]');
    const feeValue = parseFee(fee.value);
    if (name.value.trim().length < 2 || feeValue == null) {
      A.ui.toast(feeValue == null ? 'El costo de envío tiene que ser un número, por ejemplo 1500.' : 'Escribí el nombre del barrio.', 'error');
      name.value = name.dataset.original;
      fee.value = fee.dataset.original;
      return;
    }
    try {
      await A.client.rpc('admin_save_zone', {
        p: { id: zone.id, name: name.value, fee: feeValue, active: row.querySelector('[name="active"]').checked },
      });
      A.ui.toast(`Guardaste ${name.value.trim()}.`);
      await load();
    } catch (err) {
      A.ui.fail(err);
    }
  }

  A.views = A.views || {};
  A.views.zonas = {
    init(el) {
      root = el;
      root.innerHTML = `
        <div class="view-head">
          <h1 class="view-title">Zonas de delivery</h1>
        </div>
        <p class="view-intro">El cliente elige su barrio y el envío se calcula solo. Destildá <strong>Activo</strong> para dejar de llegar a un barrio sin borrarlo. El envío gratis desde cierto monto se cambia en <a href="#ajustes">Ajustes</a>.</p>
        <div data-zone-list><p class="muted">Cargando…</p></div>
        <form class="zone-add" data-zone-add novalidate>
          <h2 class="zone-add__title">Agregar un barrio</h2>
          <div class="field">
            <label class="field__label" for="za-name">Barrio</label>
            <input id="za-name" name="name" maxlength="60" placeholder="Ej: Fisherton">
          </div>
          <div class="field">
            <label class="field__label" for="za-fee">Costo de envío</label>
            <input id="za-fee" name="fee" inputmode="numeric" placeholder="Ej: 2000">
          </div>
          <button type="submit" class="btn btn--primary">Agregar barrio</button>
        </form>`;

      root.addEventListener('change', (e) => {
        const row = e.target.closest('[data-zone]');
        if (row) save(row);
      });
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.closest('[data-zone]')) e.target.blur();
      });

      root.addEventListener('click', async (e) => {
        const t = e.target.closest('button');
        const row = t && t.closest('[data-zone]');
        if (!row) return;
        const id = row.dataset.zone;
        if (t.dataset.move) {
          try {
            await A.client.rpc('admin_move', { p_kind: 'zone', p_id: id, p_dir: Number(t.dataset.move) });
            await load();
          } catch (err) {
            A.ui.fail(err);
          }
        } else if ('delete' in t.dataset && A.ui.confirmTap(t, '¿Borrar?')) {
          try {
            await A.client.rpc('admin_delete_zone', { p_id: id });
            A.ui.toast('Barrio borrado.');
            await load();
          } catch (err) {
            A.ui.fail(err);
          }
        }
      });

      $('[data-zone-add]', root).addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const name = form.elements.name.value.trim();
        const fee = parseFee(form.elements.fee.value);
        if (name.length < 2) return A.ui.toast('Escribí el nombre del barrio.', 'error');
        if (fee == null) return A.ui.toast('El costo de envío tiene que ser un número, por ejemplo 2000.', 'error');
        await A.ui.busy(form.querySelector('[type="submit"]'), async () => {
          try {
            await A.client.rpc('admin_save_zone', { p: { name, fee, active: true } });
            form.reset();
            A.ui.toast(`Agregaste ${name}.`);
            await load();
            form.elements.name.focus();
          } catch (err) {
            A.ui.fail(err);
          }
        });
      });
    },

    show() {
      load();
    },
  };
})(window.Galpon);
