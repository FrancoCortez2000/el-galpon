/* =============================================================================
   PANEL: CONEXIÓN CON SUPABASE
   -----------------------------------------------------------------------------
   Inicio de sesión, llamadas a las funciones de la base (supabase/migrations/20261010000002_funciones.sql)
   y subida de fotos. Usa la librería oficial de Supabase (cargada en
   admin.html), que se encarga de mantener la sesión abierta.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { ApiError } = G.api;

  const PHOTO_BUCKET = 'fotos';
  const PHOTO_MAX_SIDE = 1000; // px: suficiente para la carta y liviano para el celular
  const PHOTO_MAX_MB = 15;

  /** Traduce los errores más comunes a algo que el personal entienda */
  function friendly(error) {
    const msg = (error && error.message) || '';
    if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'No pudimos conectarnos. Revisá la conexión a internet.';
    if (/permission denied/i.test(msg)) return 'No tenés permiso para hacer esto.';
    if (/jwt expired|invalid jwt/i.test(msg)) return 'Tu sesión venció. Volvé a entrar.';
    return msg || 'Algo salió mal. Probá de nuevo.';
  }

  function friendlyAuth(error) {
    const msg = (error && error.message) || '';
    if (/invalid login credentials/i.test(msg)) return 'Email o clave incorrectos.';
    if (/email not confirmed/i.test(msg)) return 'Ese usuario no está confirmado. Pedile al administrador que lo confirme en Supabase.';
    if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
    if (/password should be at least|weak password/i.test(msg)) return 'La clave es muy corta o fácil. Usá al menos 8 caracteres.';
    return friendly(error);
  }

  /** Achica la foto en el navegador antes de subirla (más rápida para los clientes) */
  async function resizeImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new ApiError('No pudimos leer esa imagen. Probá con una foto JPG o PNG.', 'invalid'));
        el.src = url;
      });
      const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; // fondo blanco para PNG con transparencia
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  A.client = {
    sb: null,

    init() {
      const { url, key } = G.config.supabase;
      this.sb = window.supabase.createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'galpon-panel' },
      });
    },

    async session() {
      const { data } = await this.sb.auth.getSession();
      return data ? data.session : null;
    },

    async signIn(email, password) {
      const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
      if (error) throw new ApiError(friendlyAuth(error), 'auth');
      return data.session;
    },

    async signOut() {
      try {
        await this.sb.auth.signOut();
      } catch (_) {
        /* si no hay red igual cerramos la sesión local */
      }
    },

    /** Avisa si la sesión se cierra sola (venció o se cerró en otra pestaña) */
    onSignedOut(callback) {
      this.sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') callback();
      });
    },

    async changePassword(password) {
      const { error } = await this.sb.auth.updateUser({ password });
      if (error) throw new ApiError(friendlyAuth(error), 'invalid');
    },

    /** Llama una función de la base. Los errores llegan con un código (hint) */
    async rpc(fn, args = {}) {
      const { data, error } = await this.sb.rpc(fn, args);
      if (error) throw new ApiError(friendly(error), error.hint || error.code || null);
      return data;
    },

    /** Sube una foto de producto y devuelve su link público */
    async uploadPhoto(file) {
      if (!file || !/^image\//.test(file.type)) throw new ApiError('Elegí un archivo de imagen (JPG o PNG).', 'invalid');
      if (file.size > PHOTO_MAX_MB * 1024 * 1024) throw new ApiError(`La foto pesa más de ${PHOTO_MAX_MB} MB. Probá con otra.`, 'invalid');
      const blob = await resizeImage(file);
      const path = `productos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await this.sb.storage
        .from(PHOTO_BUCKET)
        .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
      if (error) throw new ApiError(friendly(error), 'upload');
      const { data } = this.sb.storage.from(PHOTO_BUCKET).getPublicUrl(path);
      return data.publicUrl;
    },
  };
})(window.Galpon);
