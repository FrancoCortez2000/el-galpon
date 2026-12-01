/* =============================================================================
   CONFIGURACIÓN DEL NEGOCIO
   -----------------------------------------------------------------------------
   Datos de base del sitio. Con la base de datos conectada (supabase), lo
   que se carga en el panel de administración (admin.html) reemplaza a lo de
   acá: carta, WhatsApp, envío, demoras, alias, zonas, horarios, dirección,
   aviso y si se toman pedidos. Lo de este archivo queda como respaldo por si
   la base no responde.

   Todos los scripts del proyecto cuelgan del objeto global `window.Galpon`
   para no ensuciar el scope global y poder abrir el sitio con doble clic
   (sin servidor), cosa que los módulos ES no permiten.
   ============================================================================= */
window.Galpon = window.Galpon || {};

Galpon.config = {
  name: 'El Galpón',

  /* Conexión con la base de datos Supabase (ver docs/INSTALACION.md).
     Se copian de Supabase → Project Settings → API.
       url  → "Project URL" (https://xxxxx.supabase.co)
       key  → "publishable key" (o "anon public" en proyectos viejos).
              Es pública por diseño: la seguridad está en la base.
     Vacío = el sitio usa los datos de este archivo y de js/data/menu.js,
     los pedidos solo se envían por WhatsApp y el panel no funciona. */
  supabase: {
    url: 'https://whmgjzjvaskonwvcdssf.supabase.co',
    key: 'sb_publishable_dK79wvxUrsZ2S954yYG5cA_mUVLJLx_',
    timeoutMs: 10000,
  },

  /* Número de WhatsApp que recibe los pedidos.
     Formato internacional, sin "+", espacios ni guiones.
     Argentina: 54 + 9 + código de área sin 0 + número sin 15.
     Ej: (0341) 15 555-1234  →  5493415551234                          */
  whatsapp: '5493410000000',

  /* Formato de moneda */
  locale: 'es-AR',
  currency: 'ARS',

  /* Zona horaria del local: abierto/cerrado se calcula con esta hora,
     no con la del dispositivo de quien visita la página. */
  timeZone: 'America/Argentina/Buenos_Aires',

  /* Pausa general de pedidos y aviso arriba de la página.
     Con la base conectada se manejan desde el panel. */
  ordersOpen: true,
  notice: '',

  /* Delivery por barrio. `freeFrom` = monto desde el que el envío es
     gratis (null para desactivar). */
  delivery: {
    freeFrom: 30000,
    eta: '35 a 45 min',
    zones: [
      { id: 'centro', name: 'Centro', fee: 1500 },
      { id: 'pichincha', name: 'Pichincha', fee: 1500 },
      { id: 'echesortu', name: 'Echesortu', fee: 2000 },
      { id: 'abasto', name: 'Abasto', fee: 2000 },
      { id: 'barrio-martin', name: 'Barrio Martin', fee: 2500 },
    ],
  },
  pickup: {
    eta: '20 min',
  },

  /* Datos para transferir (se muestran a quien elige un pago con `showAlias`) */
  transfer: {
    alias: 'elgalpon.burgers',
    holder: 'El Galpón',
  },

  /* Medios de pago que se ofrecen en el formulario.
     `askChange: true` muestra el campo "¿Con cuánto pagás?".
     `showAlias: true` muestra el alias para transferir. */
  payments: [
    { id: 'efectivo', label: 'Efectivo', askChange: true },
    { id: 'transferencia', label: 'Transferencia', showAlias: true },
    { id: 'mercadopago', label: 'Mercado Pago', showAlias: true },
  ],

  /* Dirección del local (reemplazar por la real) */
  address: {
    street: 'Av. de los Galpones 1234',
    city: 'Rosario, Santa Fe',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Av.+de+los+Galpones+1234+Rosario',
  },

  /* Redes (dejar en '' para ocultar) */
  instagram: 'elgalpon.burgers',

  /* Horarios por día. 0 = domingo … 6 = sábado.
     Cada día es una lista de turnos ['apertura', 'cierre'] en formato 24 h.
     Si el cierre es menor o igual a la apertura, se entiende que cierra
     después de medianoche. Lista vacía = cerrado. */
  schedule: {
    0: [['12:00', '15:30'], ['19:30', '00:30']],
    1: [],
    2: [['19:30', '00:00']],
    3: [['19:30', '00:00']],
    4: [['19:30', '00:00']],
    5: [['19:30', '01:00']],
    6: [['19:30', '01:00']],
  },
};
