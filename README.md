# El Galpón — sitio de pedidos

Landing de una sola página para hacer pedidos (hamburguesas, bebidas y postres)
más un panel de administración con usuario y clave. HTML, CSS y JavaScript
puro, sin compilación. La base de datos es [Supabase](https://supabase.com)
(plan gratis).

| Página         | Para quién    | Qué hace                                                        |
| -------------- | ------------- | --------------------------------------------------------------- |
| `index.html`   | Clientes      | Carta, pedido y envío por WhatsApp                              |
| `admin.html`   | El local      | Pedidos, carta, fotos, zonas, ajustes, horarios y ventas        |

## Documentación

- **[docs/INSTALACION.md](docs/INSTALACION.md)**: crear la base en Supabase,
  los usuarios y conectar el sitio (para quien instala, una sola vez).
- **[docs/MANUAL-DEL-LOCAL.md](docs/MANUAL-DEL-LOCAL.md)**: cómo usar el panel
  (para el local, sin términos técnicos).

## Sin base de datos

Si `supabase.url` y `supabase.key` están vacíos en `js/config.js`, la página
funciona igual con los datos de `js/config.js` y `js/data/menu.js`, y los
pedidos llegan solo por WhatsApp. Es también el respaldo automático si la base
no responde. El panel muestra qué falta configurar.

## Lo que se cambia en archivos (no en el panel)

| Quiero cambiar…                                     | Archivo                |
| --------------------------------------------------- | ---------------------- |
| Conexión con la base                                | `js/config.js`         |
| Medios de pago que se ofrecen                       | `js/config.js`         |
| Ilustraciones de cada producto / carta de respaldo  | `js/data/menu.js`      |
| Colores, tipografías, tamaños                       | `css/base/tokens.css`  |
| Base de datos (tablas, reglas, funciones)           | `supabase/migrations/` |

### Inventar una hamburguesa ilustrada

Las ilustraciones se arman por capas (`art.base`, `art.stack`, `art.top`) en
`js/data/menu.js` y se asocian al producto por su `id` (el mismo de la base).
Combiná las capas existentes (`patty`, `cheddar`, `bacon`, `lettuce`, `egg`,
`provoleta`…); para un ingrediente nuevo, agregalo a `LAYERS` en
`js/modules/art.js`. Un producto cargado en el panel sin dibujo propio usa uno
genérico de su categoría, o la foto si se le subió una.

## Estructura

```
index.html                 página de pedidos
admin.html                 panel de administración (no indexado)
assets/favicon.svg
assets/img/productos/      fotos de la carta (libres de uso, ver docs/CREDITOS-FOTOS.md)
supabase/
  config.toml              configuración de la CLI de Supabase
  migrations/              cambios de la base, en orden (se aplican con la CLI)
  seed.sql                 carta, zonas y ajustes de ejemplo (opcional)
package.json               solo trae la CLI de Supabase (npm install)
docs/                      instalación, manual del local y créditos de las fotos
css/
  base/        tokens.css (variables), reset.css, global.css
  components/  buttons.css, forms.css, art.css
  sections/    header, hero, steps, menu, order, info, footer
  pages/       admin.css
js/
  config.js                datos del negocio + conexión con la base
  data/menu.js             carta de respaldo e ilustraciones
  utils/helpers.js         DOM, dinero, texto, portapapeles, localStorage
  modules/                 página pública (y piezas que usa el panel)
    api.js                 conexión con la base (carta y registro de pedidos)
    remote.js              trae la carta de la base y la aplica
    catalog.js             búsquedas en la carta, zonas y totales
    cart.js                estado del pedido (persiste en el navegador)
    hours.js               abierto/cerrado y tabla de horarios
    art.js                 ilustraciones SVG por capas
    menu.js                dibuja el menú y maneja "Agregar"
    order.js               comanda: pedido → datos → enviado (+ registro)
    tracker.js             seguimiento del pedido (ícono en el header)
    whatsapp.js            arma el mensaje y el link al chat
    ui.js                  hoja del pedido en celulares, avisos, zonas
  main.js                  arranque de la página
  admin/                   panel
    client.js              sesión, llamadas a la base y subida de fotos
    ui.js                  avisos, confirmaciones y ventana de edición
    app.js                 ingreso, roles y navegación entre secciones
    views/                 orders (Pedidos), menu (Carta), zones, settings, sales
```

Todos los scripts se registran en el objeto global `window.Galpon` y se cargan
en orden desde el HTML (no se usan módulos ES para que la página funcione sin
servidor). El panel usa además la librería oficial `supabase-js` desde CDN.

## Cómo funciona un pedido

1. El cliente arma el pedido con la carta de la base (con copia en el
   navegador para que la página cargue al instante).
2. Al tocar **Enviar pedido por WhatsApp** se genera un número de pedido
   (ej. `#K7Q4`) y:
   - se abre WhatsApp con el pedido escrito y ese número;
   - en paralelo, el pedido se registra con la función `create_order`, que
     **vuelve a calcular precios y envío** con los datos de la base.
3. El local lo ve en **Pedidos** del panel y lo mueve de estado.
4. El cliente ve ese estado en la página (ícono del header, `tracker.js`).
   La función `order_status` pide número **y** teléfono, así nadie puede
   consultar un pedido ajeno.

Cada línea del pedido es producto + opción + extras. Los extras se definen
una vez (panel → Carta → Extras) y cada producto elige cuáles admite;
`create_order` rechaza extras que el producto no admite o que están agotados.

## Seguridad

- Nadie accede a las tablas directamente: solo a funciones, y cada una revisa
  el rol (visitante, cocina o admin). Detalle en `supabase/migrations/`.
- La clave pública de Supabase va en el sitio a propósito; la secreta nunca.
- Solo un admin puede subir fotos.

## Cómo escalar

- **Pago online (Mercado Pago):** necesita una función de servidor (Supabase
  Edge Functions) para crear el cobro y confirmar el pago.
- **Extras por producto (papas cheddar, medallón extra):** el carrito agrupa
  por `producto + variante`; sumar extras implica extender la clave de línea
  en `js/modules/cart.js` y la validación en `create_order`.
- **Sección nueva en el panel:** un archivo en `js/admin/views/`, su
  `<section data-view>` en `admin.html` y una entrada en `SECTIONS` de
  `js/admin/app.js` con los roles que la ven.
