/* =============================================================================
   PANEL: PIEZAS DE INTERFAZ COMPARTIDAS
   -----------------------------------------------------------------------------
   Avisos (toast), confirmación de dos toques, botones "Guardando…" y la
   ventana de edición (<dialog>) que usan todas las secciones del panel.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { $ } = G.dom;

  let toastTimer = null;

  A.ui = {
    esc: G.dom.esc,
    money: (n) => G.format.money(n),

    /** Aviso breve abajo de la pantalla. kind: 'ok' | 'error' */
    toast(message, kind = 'ok') {
      const el = $('[data-toast]');
      el.textContent = message;
      el.classList.toggle('is-error', kind === 'error');
      el.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('is-visible'), kind === 'error' ? 6000 : 3000);
    },

    /**
     * Acciones peligrosas (borrar, cancelar) piden un segundo toque.
     * Devuelve true solo en el segundo toque.
     */
    confirmTap(btn, question = '¿Seguro? Tocá de nuevo') {
      if (btn.dataset.armed === 'yes') {
        btn.dataset.armed = '';
        btn.textContent = btn.dataset.label;
        return true;
      }
      btn.dataset.label = btn.textContent;
      btn.dataset.armed = 'yes';
      btn.textContent = question;
      setTimeout(() => {
        if (btn.dataset.armed === 'yes') {
          btn.dataset.armed = '';
          btn.textContent = btn.dataset.label;
        }
      }, 3500);
      return false;
    },

    /** Deshabilita el botón mientras corre `task` y muestra un texto de espera */
    async busy(btn, task, label = 'Guardando…') {
      const original = btn ? btn.textContent : '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = label;
      }
      try {
        return await task();
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = original;
        }
      }
    },

    /** Muestra el error de una llamada a la base */
    fail(err) {
      A.ui.toast(err && err.message ? err.message : 'Algo salió mal. Probá de nuevo.', 'error');
      if (err && err.code === 'auth') A.app.sessionLost();
    },

    /* --------------------------------------------------- Ventana de edición */
    /**
     * Abre la ventana con el HTML dado.
     * @param {string} html     contenido del <form>
     * @param {object} opts
     *   onSubmit(form, submitter) → Promise; si termina bien, se cierra
     *   onReady(form)            para enganchar eventos propios
     */
    openDialog(html, { onSubmit, onReady } = {}) {
      const dialog = $('[data-dialog]');
      dialog.innerHTML = `<form class="dialog__form" method="dialog" novalidate>${html}</form>`;
      const form = dialog.querySelector('form');

      form.addEventListener('click', (e) => {
        if (e.target.closest('[data-close]')) dialog.close();
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!onSubmit) return dialog.close();
        const submitter = e.submitter || form.querySelector('[type="submit"]');
        try {
          await A.ui.busy(submitter, () => onSubmit(form, submitter));
          dialog.close();
        } catch (err) {
          const box = form.querySelector('[data-form-error]');
          if (box) {
            box.textContent = err.message;
            box.hidden = false;
            box.scrollIntoView({ block: 'nearest' });
          } else {
            A.ui.fail(err);
          }
        }
      });

      if (onReady) onReady(form);
      dialog.showModal();
      const first = form.querySelector('input:not([type="hidden"]), select, textarea');
      if (first) first.focus();
      return form;
    },

    closeDialog() {
      const dialog = $('[data-dialog]');
      if (dialog.open) dialog.close();
    },
  };
})(window.Galpon);
