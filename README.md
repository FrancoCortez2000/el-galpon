# El Galpón — web de pedidos para una hamburguesería

Una página donde el cliente arma su pedido (hamburguesas, bebidas y postres),
elige delivery o retiro y lo envía por WhatsApp. HTML, CSS y JavaScript puro:
sin frameworks, sin dependencias y sin paso de compilación.

**Demo en vivo: https://francocortez2000.github.io/el-galpon/**

> Es un proyecto de portfolio: el local no existe y los pedidos no son reales.
> En la demo, en vez de abrir WhatsApp, la página muestra el mensaje que le
> llegaría al local.

![Menú con la comanda del pedido](docs/captura.png)

## Probala en un minuto

1. Elegí una hamburguesa, cambiá de simple a doble (mirá cómo cae la capa
   nueva) y sumale un extra.
2. En **Tu pedido**, elegí delivery y un barrio: el envío se calcula solo, y
   avisa cuánto falta para el envío gratis.
3. Completá los datos y tocá **Enviar pedido**: aparece el mensaje armado,
   listo para WhatsApp, con un número de pedido.
4. Tocá **Ver el seguimiento**: el estado avanza solo (recibido, en
   preparación, en camino, entregado), aunque recargues la página.

Funciona igual en el celular: el pedido se abre como una hoja desde abajo.

## Qué tiene de interesante

- **Ilustraciones hechas con código.** Cada hamburguesa es un SVG armado por
  capas (pan, medallón, cheddar, panceta…). Al pasar de simple a doble solo
  caen las capas nuevas. Respeta "reducir movimiento" del sistema.
- **Pedido completo en el navegador.** Opciones por producto (tamaño, sabor),
  extras, cantidades, delivery por barrio con costo propio, envío gratis desde
  un monto, distintos medios de pago con vuelto o alias para transferir.
- **Recuerda al cliente.** El pedido en curso y los datos de contacto quedan
  guardados en el navegador para la próxima visita.
- **Horarios reales.** Abierto/cerrado con turnos que cruzan la medianoche,
  calculado con la hora de Argentina sin importar la zona horaria de quien
  visita ("Cerrado. Abrimos mañana a las 19:30").
- **Accesible.** Navegable con teclado, foco atrapado en la hoja del celular,
  errores de formulario anunciados y con el foco en el primer campo a
  corregir, avisos para lectores de pantalla y contraste cuidado.
- **Números de pedido legibles.** Cuatro caracteres sin letras que se
  confunden por teléfono (sin 0/O ni 1/I).

## Tecnologías

- **Sitio:** HTML, CSS (variables, grid, `color-mix`) y JavaScript moderno,
  sin librerías. Ilustraciones en SVG generadas desde JavaScript.
- **Tests:** test runner nativo de Node (`node --test`) cargando los scripts
  en `node:vm`.
- **Publicación:** GitHub Pages con GitHub Actions.
- **Versión con backend:** Supabase (PostgreSQL, funciones SQL, seguridad por
  filas, autenticación y almacenamiento de fotos) y `supabase-js` en el panel.

## Decisiones técnicas

- **Sin framework ni build.** Para una página de este tamaño alcanza con
  JavaScript moderno; carga rápido y se puede abrir con doble clic.
- **Sin módulos ES, a propósito.** Los scripts se registran en un objeto
  global (`window.Galpon`) y se cargan en orden con `defer`, para que la
  página funcione incluso abierta como archivo local (`file://`), donde los
  módulos ES no cargan.
- **Un módulo por responsabilidad.** Carrito, carta, horarios, ilustraciones,
  comanda, seguimiento y mensaje de WhatsApp están separados en `js/modules/`;
  los datos del negocio viven en `js/config.js` y `js/data/menu.js`.
- **CSS con tokens.** Colores, tipografías y espacios salen de variables en
  `css/base/tokens.css`; el resto está separado por componente y sección.

## Versión con backend (no publicada)

El repositorio incluye también una versión completa con base de datos en
[Supabase](https://supabase.com) (PostgreSQL) y un **panel de administración**
(`admin.html`) con usuarios y roles. La demo publicada no la usa.

- Pedidos que aparecen solos en el panel (se actualiza cada 10 segundos),
  con estados (nuevo, en preparación, listo, entregado) que el cliente ve
  desde la página.
- Carta, fotos, extras, zonas de envío, horarios y ajustes editables desde el
  panel, sin tocar código. Resumen de ventas.
- Seguridad en la base: nadie accede a las tablas directamente, solo a
  funciones que revisan el rol (visitante, cocina o admin). Al registrar un
  pedido, la base **vuelve a calcular precios y envío**, así un cliente no
  puede alterar el total. Para consultar un pedido se piden número **y**
  teléfono.

Migraciones en `supabase/migrations/`. Cómo instalarla: [docs/INSTALACION.md](docs/INSTALACION.md).
Manual de uso del panel: [docs/MANUAL-DEL-LOCAL.md](docs/MANUAL-DEL-LOCAL.md).
Para activarla: `demo: false` y los datos de Supabase en `js/config.js`.

## Correrla en tu computadora

Abrí `index.html` con doble clic, o servila con cualquier servidor estático:

```bash
npx serve .
```

Tests (Node 22 o superior, sin dependencias):

```bash
npm test
```

## Estructura

```
index.html             página de pedidos
admin.html             panel de administración (versión con backend)
css/                   tokens, componentes y secciones
js/config.js           datos del negocio y modo demo
js/data/menu.js        carta e ilustraciones
js/modules/            carrito, carta, comanda, horarios, seguimiento…
js/admin/              panel (versión con backend)
supabase/              base de datos: tablas, funciones y reglas
tests/                 tests de la lógica (node --test)
.github/workflows/     publicación en GitHub Pages (solo el sitio público)
```

## Créditos

Fotos de la carta con licencia CC0 / dominio público: detalle en
[docs/CREDITOS-FOTOS.md](docs/CREDITOS-FOTOS.md).
