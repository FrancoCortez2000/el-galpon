/* =============================================================================
   PANEL: ARRANQUE, INGRESO Y NAVEGACIÓN
   -----------------------------------------------------------------------------
   · Si no hay base configurada, explica qué falta.
   · Si no hay sesión, pide email y clave.
   · Con sesión, muestra las secciones que permite el rol:
       admin  → Pedidos, Carta, Zonas, Ajustes, Ventas
       cocina → Pedidos
   La sección activa va en la dirección (#pedidos, #carta…), así se puede
   guardar un acceso directo a cada una.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const A = (G.admin = G.admin || {});
  const { $, $$, esc } = G.dom;

  const SECTIONS = [
    { id: 'pedidos', label: 'Pedidos', roles: ['admin', 'cocina'] },
    { id: 'carta', label: 'Carta', roles: ['admin'] },
    { id: 'zonas', label: 'Zonas', roles: ['admin'] },
    { id: 'ajustes', label: 'Ajustes', roles: ['admin'] },
    { id: 'ventas', label: 'Ventas', roles: ['admin'] },
  ];

  let profile = null;
  let current = null;
  const initialized = new Set();

  const allowed = () => SECTIONS.filter((s) => profile && s.roles.includes(profile.role));

  /* ---------------------------------------------------------- Pantallas */
  function screen(name) {
    $$('[data-screen]').forEach((el) => {
      el.hidden = el.dataset.screen !== name;
    });
    $('[data-tabs]').hidden = name !== 'panel';
    $('[data-user]').hidden = name !== 'panel';
  }

  function renderTabs() {
    $('[data-tabs]').innerHTML = allowed()
      .map((s) => `<a class="admin-tab" href="#${s.id}" data-tab="${s.id}">${esc(s.label)}<span class="admin-tab__badge" data-badge="${s.id}" hidden></span></a>`)
      .join('');
    $('[data-user-name]').textContent = profile.name || profile.email;
    const roleLabel = profile.role === 'admin' ? 'Administrador' : 'Cocina';
    /* Si el nombre ya dice el rol (ej. un usuario "Cocina"), no se repite */
    $('[data-user-role]').textContent = (profile.name || '').toLowerCase() === roleLabel.toLowerCase() ? '' : roleLabel;
  }

  /* ---------------------------------------------------------- Navegación */
  function route() {
    if (!profile) return;
    const list = allowed();
    const wanted = location.hash.replace('#', '');
    const section = list.find((s) => s.id === wanted) || list[0];
    if (section.id !== wanted) history.replaceState(null, '', `#${section.id}`);

    $$('[data-view]').forEach((el) => {
      el.hidden = el.dataset.view !== section.id;
    });
    $$('[data-tab]').forEach((t) => {
      if (t.dataset.tab === section.id) t.setAttribute('aria-current', 'page');
      else t.removeAttribute('aria-current');
    });

    const view = A.views[section.id];
    const el = $(`[data-view="${section.id}"]`);
    if (!initialized.has(section.id)) {
      view.init(el);
      initialized.add(section.id);
    }
    current = section.id;
    view.show();
  }

  /* ---------------------------------------------------------- Sesión */
  async function enter({ sound = false } = {}) {
    try {
      profile = await A.client.rpc('my_profile');
    } catch (err) {
      await A.client.signOut();
      profile = null;
      screen('login');
      const msg = err.code === 'auth'
        ? 'Tu usuario no tiene acceso al panel. Pedile al administrador que te dé un rol.'
        : err.message;
      loginError(msg);
      return;
    }
    screen('panel');
    renderTabs();
    /* Pedidos se consulta siempre (para avisar de pedidos nuevos en cualquier sección) */
    if (!initialized.has('pedidos')) {
      A.views.pedidos.init($('[data-view="pedidos"]'));
      initialized.add('pedidos');
    }
    A.views.pedidos.start({ sound });
    route();
  }

  function loginError(message) {
    const el = $('#e-login');
    el.textContent = message || '';
    el.hidden = !message;
  }

  async function login(e) {
    e.preventDefault();
    const form = e.target;
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || !password) return loginError('Escribí tu email y tu clave.');
    loginError('');
    await A.ui.busy(form.querySelector('[type="submit"]'), async () => {
      try {
        await A.client.signIn(email, password);
        form.reset();
        /* El toque en "Entrar" permite activar el sonido de pedidos nuevos */
        await enter({ sound: true });
      } catch (err) {
        loginError(err.message);
        form.elements.password.select();
      }
    }, 'Entrando…');
  }

  async function logout(message) {
    A.views.pedidos.stop();
    profile = null;
    await A.client.signOut();
    screen('login');
    loginError(message || '');
    document.title = 'Panel | El Galpón';
    $('#f-email').focus();
  }

  /* ---------------------------------------------------------- API */
  A.app = {
    /** Mensaje fijo arriba (problemas de conexión) */
    alert(message) {
      const el = $('[data-alert]');
      el.textContent = message || '';
      el.hidden = !message;
    },

    /** Numerito en una pestaña (ej. pedidos nuevos) */
    setBadge(id, n) {
      const el = $(`[data-badge="${id}"]`);
      if (!el) return;
      el.textContent = n;
      el.hidden = !n;
    },

    /** La base dice que no hay sesión válida */
    sessionLost() {
      if (profile) logout('Tu sesión terminó. Volvé a entrar.');
    },

    get current() {
      return current;
    },
  };

  async function init() {
    if (!G.api.enabled() || !window.supabase) {
      screen('setup');
      return;
    }
    A.client.init();
    $('[data-login]').addEventListener('submit', login);
    $('[data-logout]').addEventListener('click', () => logout(''));
    window.addEventListener('hashchange', route);
    A.client.onSignedOut(() => {
      if (profile) logout('Tu sesión terminó. Volvé a entrar.');
    });

    const session = await A.client.session();
    if (session) await enter();
    else {
      screen('login');
      $('#f-email').focus();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.Galpon);
