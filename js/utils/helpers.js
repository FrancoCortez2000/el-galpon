/* =============================================================================
   UTILIDADES
   -----------------------------------------------------------------------------
   Funciones chicas y sin estado que usan varios módulos:
   selección de nodos, escape de HTML, formato de dinero y localStorage seguro.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  /* ------------------------------------------------------------------ DOM */
  G.dom = {
    $: (selector, scope = document) => scope.querySelector(selector),
    $$: (selector, scope = document) => Array.from(scope.querySelectorAll(selector)),

    /** Escapa texto para insertarlo en un template HTML sin riesgos. */
    esc(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /** Lee una propiedad anidada: get(obj, 'delivery.eta') */
    get(obj, path) {
      return path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
    },
  };

  /* --------------------------------------------------------------- Dinero */
  let moneyFormatter = null;

  G.format = {
    /** 12900 → "$ 12.900" */
    money(amount) {
      if (!moneyFormatter) {
        moneyFormatter = new Intl.NumberFormat(G.config.locale, {
          style: 'currency',
          currency: G.config.currency,
          maximumFractionDigits: 0,
        });
      }
      return moneyFormatter.format(amount);
    },
  };

  /* ---------------------------------------------------------------- Texto */
  G.text = {
    /** "Cola sin azúcar" → "cola-sin-azucar". Mismo criterio que public.slugify en la base (supabase/migrations) */
    slug(value) {
      return String(value ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    },
  };

  /* ---------------------------------------------------------- Portapapeles */
  /** Copia texto. Si el navegador no deja, selecciona el texto del elemento `fallbackEl`. */
  G.copy = async function copy(text, fallbackEl) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      if (fallbackEl) {
        const range = document.createRange();
        range.selectNodeContents(fallbackEl);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
      return false;
    }
  };

  /* --------------------------------------------------------- localStorage */
  /* El almacenamiento puede no estar disponible (modo privado, bloqueos):
     cada acceso va envuelto en try/catch y el sitio funciona igual sin él. */
  G.storage = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (_) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (_) {
        /* sin almacenamiento: seguimos en memoria */
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key);
      } catch (_) {
        /* idem */
      }
    },
  };
})(window.Galpon);
