/* =============================================================================
   PANEL › CARTA
   -----------------------------------------------------------------------------
   Lista de categorías y productos.
     · En cada fila: precio y "Disponible" se cambian ahí mismo.
     · "Editar" abre la ficha completa: nombre, descripción, foto, opciones
       (tamaños, sabores), extras que admite y si se muestra en la página.
     · Arriba, la lista de extras (panceta, cheddar…) con su precio.
   Solo para el rol admin.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { esc, money } = A.ui;
  const { $ } = G.dom;

  const state = { categories: [], products: [], extras: [] };
  let root = null;

  /* Ilustraciones: salen de js/data/menu.js por id (como en la página) */
  let LOCAL = new Map();

  function withArt(p) {
    const lp = LOCAL.get(p.id);
    const variants = (p.variants || []).map((v) => {
      const lv = lp && lp.variants ? lp.variants.find((x) => x.id === v.id) : null;
      return { ...v, art: lv ? lv.art : undefined, patties: v.patties || (lv && lv.patties) || null };
    });
    return { ...p, art: lp ? lp.art : undefined, variants: variants.length ? variants : undefined };
  }

  function artOf(p) {
    const full = withArt(p);
    return G.art.render(full, G.catalog.variant(full, null));
  }

  /** "12.900", "$ 12900", "12900" → 12900 (o null si no es un número) */
  function parsePrice(value) {
    const digits = String(value || '').replace(/[$\s.]/g, '');
    return /^\d{1,7}$/.test(digits) ? Number(digits) : null;
  }

  /* ------------------------------------------------------------- Lista */
  function rowTemplate(p) {
    const variants = p.variants || [];
    const meta = variants.length > 1 ? `${variants.length} opciones: ${variants.map((v) => v.name).join(', ')}` : '';
    return `
      <li class="item-row${p.soldOut ? ' is-sold-out' : ''}${p.visible ? '' : ' is-hidden'}" data-product="${esc(p.id)}">
        <div class="item-row__art">${artOf(p)}</div>
        <div class="item-row__main">
          <p class="item-row__name">
            ${esc(p.name)}
            ${p.visible ? '' : '<span class="pill">Oculto en la página</span>'}
            ${p.tag ? `<span class="pill pill--tag">${esc(p.tag)}</span>` : ''}
          </p>
          ${meta ? `<p class="item-row__meta">${esc(meta)}</p>` : ''}
        </div>
        <label class="price-field">
          <span class="visually-hidden">Precio de ${esc(p.name)}</span>
          <span aria-hidden="true">$</span>
          <input type="text" inputmode="numeric" value="${p.price}" data-price data-original="${p.price}">
        </label>
        <label class="check">
          <input type="checkbox" data-available${p.soldOut ? '' : ' checked'}>
          <span>Disponible</span>
        </label>
        <div class="item-row__tools">
          <button type="button" class="icon-btn" data-move-product="-1" aria-label="Subir ${esc(p.name)}">↑</button>
          <button type="button" class="icon-btn" data-move-product="1" aria-label="Bajar ${esc(p.name)}">↓</button>
          <button type="button" class="btn btn--ghost btn--sm" data-edit-product>Editar</button>
        </div>
      </li>`;
  }

  /* ------------------------------------------------------------ Extras */
  function extraRowTemplate(x) {
    const used = state.products.filter((p) => (p.extras || []).some((e) => e.id === x.id)).length;
    return `
      <li class="extra-row${x.soldOut ? ' is-off' : ''}" data-extra="${esc(x.id)}">
        <label class="extra-row__name">
          <span class="visually-hidden">Nombre del extra</span>
          <input name="name" value="${esc(x.name)}" maxlength="40" data-original="${esc(x.name)}">
        </label>
        <label class="price-field">
          <span class="visually-hidden">Precio de ${esc(x.name)}</span>
          <span aria-hidden="true">+$</span>
          <input name="price" inputmode="numeric" value="${x.price}" data-original="${x.price}">
        </label>
        <label class="check">
          <input type="checkbox" name="available"${x.soldOut ? '' : ' checked'}>
          <span>Disponible</span>
        </label>
        <p class="extra-row__used muted">En ${used} ${used === 1 ? 'producto' : 'productos'}</p>
        <div class="item-row__tools">
          <button type="button" class="icon-btn" data-move-extra="-1" aria-label="Subir ${esc(x.name)}">↑</button>
          <button type="button" class="icon-btn" data-move-extra="1" aria-label="Bajar ${esc(x.name)}">↓</button>
          <button type="button" class="link-btn link-btn--danger" data-delete-extra>Borrar</button>
        </div>
      </li>`;
  }

  function renderExtras() {
    const box = $('[data-extras-list]', root);
    if (!box) return;
    box.innerHTML = state.extras.length
      ? `<ul class="extra-list">${state.extras.map(extraRowTemplate).join('')}</ul>`
      : '<p class="muted">Todavía no hay extras. Agregá el primero abajo.</p>';
  }

  /** Casillas de la ficha del producto: qué extras admite */
  function extrasChecklist(p) {
    if (!state.extras.length) {
      return '<p class="field__hint">Todavía no hay extras. Crealos arriba de todo, en la sección Extras.</p>';
    }
    const has = (id) => (p.extras || []).some((e) => e.id === id);
    return `
      <div class="checks">
        ${state.extras.map((x) => `
          <label class="check">
            <input type="checkbox" name="extras" value="${esc(x.id)}"${has(x.id) ? ' checked' : ''}>
            <span>${esc(x.name)} <small class="muted">+${money(x.price)}</small></span>
          </label>`).join('')}
      </div>
      <p class="field__hint">Los extras y sus precios se cambian arriba de todo, en la sección Extras.</p>`;
  }

  async function saveExtra(row) {
    const extra = state.extras.find((x) => x.id === row.dataset.extra);
    const name = row.querySelector('[name="name"]');
    const price = row.querySelector('[name="price"]');
    const value = parsePrice(price.value);
    if (name.value.trim().length < 2 || value == null) {
      A.ui.toast(value == null ? 'El precio del extra tiene que ser un número, por ejemplo 1500.' : 'Escribí el nombre del extra.', 'error');
      name.value = name.dataset.original;
      price.value = price.dataset.original;
      return;
    }
    try {
      await A.client.rpc('admin_save_extra', {
        p: { id: extra.id, name: name.value, price: value, soldOut: !row.querySelector('[name="available"]').checked },
      });
      A.ui.toast(`Guardaste ${name.value.trim()}.`);
      await load();
    } catch (err) {
      A.ui.fail(err);
    }
  }

  function render() {
    if (!root) return;
    const list = $('[data-menu-list]', root);
    if (!state.categories.length) {
      list.innerHTML = `
        <div class="empty">
          <p><strong>Todavía no hay categorías.</strong></p>
          <p>Creá la primera (por ejemplo "Hamburguesas") con el botón de arriba.</p>
        </div>`;
      return;
    }
    list.innerHTML = state.categories.map((c) => {
      const items = state.products.filter((p) => p.category === c.id);
      return `
        <section class="cat-block" data-category="${esc(c.id)}" aria-labelledby="cat-${esc(c.id)}">
          <header class="cat-block__head">
            <h2 class="cat-block__title" id="cat-${esc(c.id)}">${esc(c.name)}</h2>
            <span class="muted">${items.length} ${items.length === 1 ? 'producto' : 'productos'}</span>
            <div class="cat-block__tools">
              <button type="button" class="icon-btn" data-move-category="-1" aria-label="Subir la categoría ${esc(c.name)}">↑</button>
              <button type="button" class="icon-btn" data-move-category="1" aria-label="Bajar la categoría ${esc(c.name)}">↓</button>
              <button type="button" class="btn btn--ghost btn--sm" data-edit-category>Editar categoría</button>
            </div>
          </header>
          ${items.length ? `<ul class="item-list">${items.map(rowTemplate).join('')}</ul>` : '<p class="muted cat-block__empty">Sin productos todavía.</p>'}
          <button type="button" class="btn btn--ghost btn--sm cat-block__add" data-new-product>Agregar producto a ${esc(c.name)}</button>
        </section>`;
    }).join('');
  }

  async function load() {
    try {
      const data = await A.client.rpc('admin_menu');
      state.categories = data.categories || [];
      state.products = data.products || [];
      state.extras = data.extras || [];
      render();
      renderExtras();
    } catch (err) {
      A.ui.fail(err);
    }
  }

  /* --------------------------------------------------- Cambios rápidos */
  async function quick(id, patch, okMessage) {
    try {
      const updated = await A.client.rpc('admin_quick_product', { p_id: id, p: patch });
      const i = state.products.findIndex((p) => p.id === id);
      if (i >= 0) state.products[i] = updated;
      render();
      A.ui.toast(okMessage(updated));
    } catch (err) {
      A.ui.fail(err);
      render(); // vuelve a mostrar el valor guardado
    }
  }

  async function move(kind, id, dir) {
    try {
      await A.client.rpc('admin_move', { p_kind: kind, p_id: id, p_dir: dir });
      await load();
      const again = root.querySelector(`[data-${kind}="${CSS.escape(id)}"] [data-move-${kind}="${dir}"]`);
      if (again) again.focus();
    } catch (err) {
      A.ui.fail(err);
    }
  }

  /* --------------------------------------------------- Ficha de producto */
  function variantRow(v = {}) {
    const patties = v.patties || '';
    return `
      <div class="variant-row" data-variant-row>
        <label class="variant-row__name">
          <span class="variant-row__label">Opción</span>
          <input name="v-name" value="${esc(v.name || '')}" placeholder="Ej: Doble" maxlength="40">
        </label>
        <label class="variant-row__delta">
          <span class="variant-row__label">Recargo ($)</span>
          <input name="v-delta" inputmode="numeric" value="${esc(v.delta || 0)}">
        </label>
        <label class="variant-row__patties">
          <span class="variant-row__label">Medallones</span>
          <select name="v-patties">
            <option value=""${patties ? '' : ' selected'}>No aplica</option>
            ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}"${Number(patties) === n ? ' selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
        <label class="check variant-row__sold">
          <input type="checkbox" name="v-soldout"${v.soldOut ? ' checked' : ''}>
          <span>Agotado</span>
        </label>
        <button type="button" class="icon-btn" data-remove-variant aria-label="Quitar esta opción">×</button>
      </div>`;
  }

  function photoPreview(product, imageUrl) {
    return imageUrl
      ? `<img src="${esc(imageUrl)}" alt="Foto actual">`
      : `<div class="photo-field__art">${artOf({ ...product, image: '' })}</div>`;
  }

  function openProduct(product, categoryId) {
    const isNew = !product;
    const p = product || { id: null, category: categoryId, name: '', description: '', price: '', tag: '', soldOut: false, visible: true, image: '', variantLabel: '', variants: [] };

    const html = `
      <header class="dialog__head">
        <h2 class="dialog__title">${isNew ? 'Nuevo producto' : `Editar ${esc(p.name)}`}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Cerrar sin guardar">×</button>
      </header>
      <div class="dialog__body">
        <p class="form-error" data-form-error role="alert" hidden></p>
        <div class="form-grid">
          <div class="field">
            <label class="field__label" for="pe-name">Nombre</label>
            <input id="pe-name" name="name" value="${esc(p.name)}" maxlength="60" required>
          </div>
          <div class="field">
            <label class="field__label" for="pe-category">Categoría</label>
            <select id="pe-category" name="category">
              ${state.categories.map((c) => `<option value="${esc(c.id)}"${c.id === p.category ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="pe-price">Precio</label>
            <p class="field__hint" id="pe-price-hint">Sin puntos, ej: 12900. Si tiene opciones, es el precio de la primera.</p>
            <input id="pe-price" name="price" inputmode="numeric" value="${esc(p.price)}" aria-describedby="pe-price-hint" required>
          </div>
          <div class="field">
            <label class="field__label" for="pe-tag">Etiqueta <span class="field__optional">(opcional)</span></label>
            <p class="field__hint" id="pe-tag-hint">Un cartelito sobre el nombre, ej: Nueva.</p>
            <input id="pe-tag" name="tag" value="${esc(p.tag)}" maxlength="30" aria-describedby="pe-tag-hint">
          </div>
          <div class="field form-grid__full">
            <label class="field__label" for="pe-description">Descripción</label>
            <textarea id="pe-description" name="description" rows="2" maxlength="240">${esc(p.description)}</textarea>
          </div>
          <div class="form-grid__full checks">
            <label class="check"><input type="checkbox" name="visible"${p.visible ? ' checked' : ''}><span>Mostrar en la página</span></label>
            <label class="check"><input type="checkbox" name="soldOut"${p.soldOut ? ' checked' : ''}><span>Agotado por hoy</span></label>
          </div>
        </div>

        <fieldset class="dialog__section photo-field">
          <legend>Foto</legend>
          <div class="photo-field__row">
            <div class="photo-field__preview" data-photo-preview>${photoPreview(p, p.image)}</div>
            <div class="photo-field__actions">
              <label class="btn btn--ghost btn--sm photo-field__pick">
                <span data-photo-label>${p.image ? 'Cambiar foto' : 'Subir foto'}</span>
                <input type="file" accept="image/*" class="visually-hidden" data-photo-input>
              </label>
              <button type="button" class="link-btn" data-photo-remove${p.image ? '' : ' hidden'}>Quitar foto</button>
              <p class="field__hint">Sin foto, la página muestra el dibujo. Se achica sola antes de subirse.</p>
            </div>
          </div>
          <input type="hidden" name="image" value="${esc(p.image)}">
        </fieldset>

        <fieldset class="dialog__section">
          <legend>Opciones (tamaños, sabores…)</legend>
          <p class="field__hint">Si el producto no tiene opciones, dejá esta parte vacía. Medallones solo sirve para el dibujo de las hamburguesas.</p>
          <div class="field">
            <label class="field__label" for="pe-variantLabel">¿Qué elige el cliente? <span class="field__optional">(opcional)</span></label>
            <input id="pe-variantLabel" name="variantLabel" value="${esc(p.variantLabel)}" placeholder="Ej: tamaño, sabor" maxlength="20">
          </div>
          <div class="variants" data-variants>${(p.variants || []).map(variantRow).join('')}</div>
          <button type="button" class="btn btn--ghost btn--sm" data-add-variant>Agregar opción</button>
        </fieldset>

        <fieldset class="dialog__section">
          <legend>Extras que se le pueden agregar</legend>
          ${extrasChecklist(p)}
        </fieldset>
      </div>
      <footer class="dialog__foot">
        ${isNew ? '' : '<button type="button" class="link-btn link-btn--danger" data-delete-product>Borrar producto</button>'}
        <button type="button" class="btn btn--ghost" data-close>Cancelar</button>
        <button type="submit" class="btn btn--primary">Guardar</button>
      </footer>`;

    A.ui.openDialog(html, {
      onReady(form) {
        const imageInput = form.querySelector('[name="image"]');
        const preview = form.querySelector('[data-photo-preview]');
        const removeBtn = form.querySelector('[data-photo-remove]');
        const pickLabel = form.querySelector('[data-photo-label]');

        form.addEventListener('change', async (e) => {
          if (!e.target.matches('[data-photo-input]')) return;
          const file = e.target.files[0];
          if (!file) return;
          pickLabel.textContent = 'Subiendo…';
          try {
            const url = await A.client.uploadPhoto(file);
            imageInput.value = url;
            preview.innerHTML = photoPreview(p, url);
            removeBtn.hidden = false;
            A.ui.toast('Foto subida. Tocá Guardar para dejarla.');
          } catch (err) {
            A.ui.fail(err);
          } finally {
            pickLabel.textContent = imageInput.value ? 'Cambiar foto' : 'Subir foto';
            e.target.value = '';
          }
        });

        form.addEventListener('click', async (e) => {
          const t = e.target.closest('button');
          if (!t) return;
          if ('photoRemove' in t.dataset) {
            imageInput.value = '';
            preview.innerHTML = photoPreview(p, '');
            removeBtn.hidden = true;
            pickLabel.textContent = 'Subir foto';
          } else if ('addVariant' in t.dataset) {
            form.querySelector('[data-variants]').insertAdjacentHTML('beforeend', variantRow());
            const rows = form.querySelectorAll('[data-variant-row]');
            rows[rows.length - 1].querySelector('input').focus();
          } else if ('removeVariant' in t.dataset) {
            t.closest('[data-variant-row]').remove();
          } else if ('deleteProduct' in t.dataset) {
            if (!A.ui.confirmTap(t, '¿Borrar? Tocá de nuevo')) return;
            try {
              await A.client.rpc('admin_delete_product', { p_id: p.id });
              A.ui.closeDialog();
              A.ui.toast(`Borraste ${p.name}.`);
              load();
            } catch (err) {
              A.ui.fail(err);
            }
          }
        });
      },

      async onSubmit(form) {
        const price = parsePrice(form.elements.price.value);
        if (form.elements.name.value.trim().length < 2) throw new Error('Escribí el nombre del producto.');
        if (price == null) throw new Error('El precio tiene que ser un número sin puntos ni comas, por ejemplo 12900.');

        const variants = Array.from(form.querySelectorAll('[data-variant-row]'))
          .map((row) => ({
            name: row.querySelector('[name="v-name"]').value.trim(),
            delta: row.querySelector('[name="v-delta"]').value.replace(/[$\s.]/g, '') || '0',
            patties: row.querySelector('[name="v-patties"]').value || null,
            soldOut: row.querySelector('[name="v-soldout"]').checked,
          }))
          .filter((v) => v.name);
        if (variants.some((v) => !/^-?\d{1,7}$/.test(v.delta))) {
          throw new Error('El recargo de cada opción tiene que ser un número, por ejemplo 2800 (o 0).');
        }

        const saved = await A.client.rpc('admin_save_product', {
          p: {
            id: p.id,
            name: form.elements.name.value,
            category: form.elements.category.value,
            price,
            tag: form.elements.tag.value,
            description: form.elements.description.value,
            visible: form.elements.visible.checked,
            soldOut: form.elements.soldOut.checked,
            image: form.elements.image.value,
            variantLabel: form.elements.variantLabel.value,
            variants,
            extras: Array.from(form.querySelectorAll('[name="extras"]:checked')).map((i) => i.value),
          },
        });
        A.ui.toast(isNew ? `Agregaste ${saved.name}.` : `Guardaste ${saved.name}.`);
        load();
      },
    });
  }

  /* --------------------------------------------------- Ficha de categoría */
  function openCategory(category) {
    const isNew = !category;
    const c = category || { id: null, name: '', note: '', layout: 'compact' };
    const html = `
      <header class="dialog__head">
        <h2 class="dialog__title">${isNew ? 'Nueva categoría' : `Editar ${esc(c.name)}`}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Cerrar sin guardar">×</button>
      </header>
      <div class="dialog__body">
        <p class="form-error" data-form-error role="alert" hidden></p>
        <div class="field">
          <label class="field__label" for="ce-name">Nombre</label>
          <input id="ce-name" name="name" value="${esc(c.name)}" maxlength="40" required>
        </div>
        <div class="field">
          <label class="field__label" for="ce-note">Nota <span class="field__optional">(opcional)</span></label>
          <p class="field__hint" id="ce-note-hint">Aparece al lado del título. Ej: Todas salen con papas fritas.</p>
          <input id="ce-note" name="note" value="${esc(c.note)}" maxlength="200" aria-describedby="ce-note-hint">
        </div>
        <fieldset class="field">
          <legend class="field__label">Cómo se muestra</legend>
          <label class="radio-card"><input type="radio" name="layout" value="full"${c.layout === 'full' ? ' checked' : ''}>
            <span><strong>Grande</strong> Un producto por fila, con dibujo grande. Ideal para hamburguesas.</span></label>
          <label class="radio-card"><input type="radio" name="layout" value="compact"${c.layout !== 'full' ? ' checked' : ''}>
            <span><strong>Compacta</strong> Dos columnas. Ideal para bebidas y postres.</span></label>
        </fieldset>
      </div>
      <footer class="dialog__foot">
        ${isNew ? '' : '<button type="button" class="link-btn link-btn--danger" data-delete-category>Borrar categoría</button>'}
        <button type="button" class="btn btn--ghost" data-close>Cancelar</button>
        <button type="submit" class="btn btn--primary">Guardar</button>
      </footer>`;

    A.ui.openDialog(html, {
      onReady(form) {
        form.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-delete-category]');
          if (!t || !A.ui.confirmTap(t, '¿Borrar? Tocá de nuevo')) return;
          try {
            await A.client.rpc('admin_delete_category', { p_id: c.id });
            A.ui.closeDialog();
            A.ui.toast(`Borraste la categoría ${c.name}.`);
            load();
          } catch (err) {
            const box = form.querySelector('[data-form-error]');
            box.textContent = err.message;
            box.hidden = false;
          }
        });
      },
      async onSubmit(form) {
        if (form.elements.name.value.trim().length < 2) throw new Error('Escribí el nombre de la categoría.');
        await A.client.rpc('admin_save_category', {
          p: { id: c.id, name: form.elements.name.value, note: form.elements.note.value, layout: form.elements.layout.value },
        });
        A.ui.toast(isNew ? 'Categoría creada.' : 'Categoría guardada.');
        load();
      },
    });
  }

  /* ------------------------------------------------------------- Vista */
  A.views = A.views || {};
  A.views.carta = {
    init(el) {
      root = el;
      LOCAL = new Map(G.menu.products.map((p) => [p.id, p]));
      root.innerHTML = `
        <div class="view-head">
          <h1 class="view-title">Carta</h1>
          <div class="view-actions">
            <button type="button" class="btn btn--primary btn--sm" data-new-category>Nueva categoría</button>
          </div>
        </div>
        <p class="view-intro">Los cambios se ven en la página en el momento. Para sacar algo por hoy, destildá <strong>Disponible</strong>.</p>
        <details class="extras-block" data-extras-block>
          <summary>
            <span class="extras-block__title">Extras</span>
            <span class="muted">Panceta, cheddar, cambio de papas… Se suman a cada producto desde su ficha.</span>
          </summary>
          <div data-extras-list></div>
          <form class="zone-add" data-extra-add novalidate>
            <h3 class="zone-add__title">Agregar un extra</h3>
            <div class="field">
              <label class="field__label" for="xa-name">Extra</label>
              <input id="xa-name" name="name" maxlength="40" placeholder="Ej: Salsa picante">
            </div>
            <div class="field">
              <label class="field__label" for="xa-price">Precio</label>
              <input id="xa-price" name="price" inputmode="numeric" placeholder="Ej: 600">
            </div>
            <button type="submit" class="btn btn--primary">Agregar extra</button>
          </form>
        </details>
        <div data-menu-list><p class="muted">Cargando la carta…</p></div>`;

      /* Extras: se guardan al salir del campo; también mover, borrar y agregar */
      root.addEventListener('change', (e) => {
        const row = e.target.closest('[data-extra]');
        if (row) saveExtra(row);
      });
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.closest('[data-extra]')) {
          e.preventDefault();
          e.target.blur();
        }
      });
      root.addEventListener('click', async (e) => {
        const t = e.target.closest('button');
        const row = t && t.closest('[data-extra]');
        if (!row) return;
        try {
          if (t.dataset.moveExtra) {
            await A.client.rpc('admin_move', { p_kind: 'extra', p_id: row.dataset.extra, p_dir: Number(t.dataset.moveExtra) });
            await load();
          } else if ('deleteExtra' in t.dataset && A.ui.confirmTap(t, '¿Borrar?')) {
            await A.client.rpc('admin_delete_extra', { p_id: row.dataset.extra });
            A.ui.toast('Extra borrado. También se sacó de los productos.');
            await load();
          }
        } catch (err) {
          A.ui.fail(err);
        }
      });
      $('[data-extra-add]', root).addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const name = form.elements.name.value.trim();
        const price = parsePrice(form.elements.price.value);
        if (name.length < 2) return A.ui.toast('Escribí el nombre del extra.', 'error');
        if (price == null) return A.ui.toast('El precio del extra tiene que ser un número, por ejemplo 600.', 'error');
        await A.ui.busy(form.querySelector('[type="submit"]'), async () => {
          try {
            await A.client.rpc('admin_save_extra', { p: { name, price } });
            form.reset();
            A.ui.toast(`Agregaste ${name}. Sumalo a los productos desde su ficha.`);
            await load();
            form.elements.name.focus();
          } catch (err) {
            A.ui.fail(err);
          }
        });
      });

      root.addEventListener('click', (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        if ('newCategory' in t.dataset) return openCategory(null);

        const cat = t.closest('[data-category]');
        const row = t.closest('[data-product]');
        if (row) {
          const product = state.products.find((p) => p.id === row.dataset.product);
          if ('editProduct' in t.dataset) return openProduct(product);
          if (t.dataset.moveProduct) return move('product', product.id, Number(t.dataset.moveProduct));
        }
        if (cat) {
          const category = state.categories.find((c) => c.id === cat.dataset.category);
          if ('newProduct' in t.dataset) return openProduct(null, category.id);
          if ('editCategory' in t.dataset) return openCategory(category);
          if (t.dataset.moveCategory) return move('category', category.id, Number(t.dataset.moveCategory));
        }
      });

      root.addEventListener('change', (e) => {
        const row = e.target.closest('[data-product]');
        if (!row) return;
        const product = state.products.find((p) => p.id === row.dataset.product);

        if (e.target.matches('[data-available]')) {
          const available = e.target.checked;
          quick(product.id, { soldOut: !available }, (p) => (available ? `${p.name} vuelve a estar disponible.` : `${p.name} quedó como agotado.`));
        } else if (e.target.matches('[data-price]')) {
          const price = parsePrice(e.target.value);
          if (price == null) {
            A.ui.toast('El precio tiene que ser un número sin puntos ni comas, por ejemplo 12900.', 'error');
            e.target.value = e.target.dataset.original;
            return;
          }
          if (price === product.price) return;
          quick(product.id, { price }, (p) => `Nuevo precio de ${p.name}: ${money(p.price)}.`);
        }
      });

      /* Enter en el precio guarda (dispara change al salir del campo) */
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('[data-price]')) e.target.blur();
      });
    },

    show() {
      load();
    },
  };
})(window.Galpon);
