/* =============================================================================
   API (conexión con la base de datos Supabase)
   -----------------------------------------------------------------------------
   La página pública solo usa tres funciones de la base (supabase/migrations):
     public_menu   carta, zonas y ajustes
     create_order  registra un pedido
     order_status  estado de un pedido propio (seguimiento)
   Se llaman con fetch directo a la API de Supabase, sin cargar su librería:
   la página queda liviana. El panel (admin.html) sí usa la librería oficial
   porque necesita iniciar sesión.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  /** Error con un código para decidir qué hacer ('paused', 'invalid', 'auth', 'network'…) */
  class ApiError extends Error {
    constructor(message, code) {
      super(message);
      this.code = code || null;
    }
  }

  /** Llama una función de la base como anónimo (lo que hace un visitante) */
  async function rpc(fn, args = {}) {
    const { url, key, timeoutMs } = G.config.supabase;
    const headers = { 'Content-Type': 'application/json', apikey: key };
    /* Las claves "anon" viejas son un JWT y van también como Authorization.
       Las "publishable" nuevas (sb_publishable_…) van solo en apikey. */
    if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 10000);
    try {
      const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
        signal: controller.signal,
        cache: 'no-store',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new ApiError((body && body.message) || `La base respondió con error ${res.status}.`, (body && body.hint) || 'http');
      }
      return body;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(err.name === 'AbortError' ? 'La base tardó demasiado en responder.' : 'No pudimos conectarnos con la base.', 'network');
    } finally {
      clearTimeout(timer);
    }
  }

  G.api = {
    ApiError,

    /** ¿Hay una base configurada? */
    enabled() {
      const s = G.config.supabase;
      return Boolean(s && s.url && s.key);
    },

    /** Carta + ajustes + zonas activas */
    getMenu() {
      return rpc('public_menu');
    },

    /** Registra un pedido. La base recalcula precios y totales. */
    createOrder(order) {
      return rpc('create_order', { p: order });
    },

    /** Estado de un pedido propio (pide número y teléfono) */
    orderStatus(number, phone) {
      return rpc('order_status', { p_number: number, p_phone: phone });
    },
  };
})(window.Galpon);
