# Instalación de la base de datos y el panel

Guía para quien instala el sitio (no para el local). Se hace una sola vez y
lleva unos 20 minutos.

Al terminar, el local va a poder entrar a `admin.html` con su email y su clave
para manejar pedidos, carta, zonas, ajustes y ventas. El manual para el local
está en [MANUAL-DEL-LOCAL.md](MANUAL-DEL-LOCAL.md).

> **Recomendación:** creá una cuenta de Google o un email del negocio
> (por ejemplo `elgalpon.pedidos@gmail.com`) y usalo para Supabase. Así los
> datos de los clientes quedan a nombre del local y no dependen de tu cuenta.

---

## 0. Requisitos

- [Node.js](https://nodejs.org) instalado.
- En la carpeta del proyecto, una sola vez: `npm install` (instala la CLI de
  Supabase en `node_modules`, que no se sube al hosting).

## 1. Crear el proyecto en Supabase

1. Entrá a [supabase.com](https://supabase.com) y creá una cuenta (sirve
   "Continue with Google").
2. **New project**:
   - Name: `el-galpon`
   - Database password: generá una y **guardala** (la pide la CLI la primera
     vez que se conecta).
   - Region: **South America (São Paulo)**, la más cercana a Argentina.
   - Plan: **Free**.
3. Esperá un par de minutos a que el proyecto termine de crearse.

## 2. Crear la base con la CLI

La base está definida en **migraciones**: archivos en `supabase/migrations/`
que se aplican en orden. Cada cambio futuro de la base es una migración
nueva, así se sabe qué tiene aplicado cada proyecto.

```bash
npm run db:login                 # abre el navegador para entrar a Supabase
npm run db:link                  # elegí el proyecto; pide la Database password
npm run db:aplicar-con-ejemplo   # crea todo y carga la carta de ejemplo
```

Esto crea las tablas, las reglas de seguridad, la carpeta de fotos y carga la
carta de ejemplo (`supabase/seed.sql`, que solo carga si la carta está vacía).
Para revisar qué migraciones tiene aplicadas el proyecto: `npm run db:estado`.

**Más adelante, para cambiar la base:**

```bash
npm run db:nueva-migracion -- nombre_del_cambio   # crea el archivo vacío
# escribís el SQL en supabase/migrations/<fecha>_nombre_del_cambio.sql
npm run db:aplicar                                 # aplica solo lo nuevo
```

> **Sin CLI:** también se puede pegar cada archivo de `supabase/migrations/`
> (en orden) y después `supabase/seed.sql` en **SQL Editor → New query →
> Run**. Pero así Supabase no lleva el registro de migraciones aplicadas, y
> mezclar los dos métodos después da problemas: elegí uno.

## 3. Crear los usuarios del panel

Hay dos roles:

| Rol      | Puede…                                                    |
| -------- | --------------------------------------------------------- |
| `admin`  | Todo: pedidos, carta, zonas, ajustes y ventas             |
| `cocina` | Solo ver y mover pedidos, y pausar la toma de pedidos     |

Para cada persona:

1. **Authentication → Users → Add user → Create new user**.
2. Email y clave. **Tildá "Auto Confirm User"**.
3. Volvé al **SQL Editor** y corré (cambiando los datos):

   ```sql
   select public.add_staff('dueno@elgalpon.com', 'admin', 'Franco');
   select public.add_staff('cocina@elgalpon.com', 'cocina', 'Cocina');
   ```

   Tiene que responder `Listo: … ahora tiene rol …`.

Un usuario que existe en Authentication pero no fue agregado con `add_staff`
**no puede hacer nada** en el panel.

## 4. Cerrar el registro público

En **Authentication → Sign In / Providers**, desactivá **Allow new users to
sign up**. Aunque quedara activado nadie tendría acceso (le faltaría el rol),
pero así nadie puede crearse un usuario.

## 5. Conectar el sitio

1. **Project Settings → API Keys** (o **Data API**, según la versión del
   panel de Supabase), o con la CLI: `npx supabase projects api-keys`.
   Copiá:
   - **Project URL**: `https://xxxxxxxx.supabase.co`
   - **Publishable key** (`sb_publishable_…`). En proyectos viejos se llama
     **anon public** y empieza con `eyJ…`; cualquiera de las dos sirve.
2. Pegalas en `js/config.js`:

   ```js
   supabase: {
     url: 'https://xxxxxxxx.supabase.co',
     key: 'sb_publishable_xxxxxxxxxxxx',
   ```

> La publishable/anon key **es pública por diseño**: va en el sitio y
> cualquiera puede verla. La seguridad está en la base (solo deja usar las
> funciones permitidas a cada rol). **Nunca** pongas en el sitio la
> *secret key* ni la *service_role key*.

## 6. Probar

1. Abrí `admin.html` y entrá con el usuario admin.
2. En **Carta**, cambiá un precio. Abrí `index.html`: el precio nuevo ya está.
3. Hacé un pedido de prueba desde `index.html`. Tiene que aparecer en
   **Pedidos** del panel en menos de 10 segundos.
4. Probá entrar con el usuario de cocina: solo ve **Pedidos**.
5. Borrá los pedidos de prueba desde el SQL Editor:

   ```sql
   delete from public.orders where customer_name = 'Prueba';
   ```

   (o cancelalos desde el panel: los cancelados no cuentan en Ventas).

---

## Mantenimiento

**Cambiar la clave de alguien.** Cada usuario puede cambiar la suya en
**Ajustes → Tu clave** (solo admin). Si alguien se la olvidó: en
Authentication → Users borrá el usuario, crealo de nuevo con una clave nueva y
volvé a correr `add_staff`.

**Sacarle el acceso a alguien:**

```sql
select public.remove_staff('mail@ejemplo.com');
```

y después borrá el usuario en Authentication → Users.

**Proyecto pausado.** Supabase pausa los proyectos gratuitos que pasan
alrededor de una semana sin uso. Con pedidos diarios no pasa; si pasara, la
página sigue funcionando con la carta guardada en cada navegador y los pedidos
llegan por WhatsApp. Se reactiva desde el panel de Supabase con **Restore
project**.

**Si la base no responde**, la página usa la última carta que leyó y, si
nunca la leyó, la de `js/data/menu.js`. Los pedidos llegan igual por WhatsApp.

## Qué hay en la base (para quien programe)

| Tabla         | Contenido                                        |
| ------------- | ------------------------------------------------ |
| `settings`    | Una fila con los ajustes del local               |
| `categories`  | Categorías de la carta                           |
| `products`    | Productos                                        |
| `variants`    | Opciones de cada producto (tamaño, sabor…)       |
| `zones`       | Barrios y costo de envío                         |
| `staff`       | Quién tiene acceso al panel y con qué rol        |
| `orders`      | Pedidos                                          |
| `order_items` | Productos de cada pedido                         |

Nadie accede a las tablas directamente (RLS activado, sin políticas). La
página y el panel solo llaman funciones (`public_menu`, `create_order`,
`kitchen_orders`, `admin_*`…), y cada función revisa el rol de quien la llama.
`create_order` recalcula todos los precios con los de la base y no confía en
lo que manda el navegador.
