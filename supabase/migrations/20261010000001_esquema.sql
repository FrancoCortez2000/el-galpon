-- =============================================================================
-- EL GALPÓN — ESQUEMA
-- -----------------------------------------------------------------------------
-- Tablas del sitio. Nadie accede a ellas directamente: RLS activado y sin
-- políticas. Todo pasa por las funciones de la migración siguiente.
-- =============================================================================

-- =============================================================================
-- 1. TABLAS
-- =============================================================================

-- Ajustes generales (una sola fila)
create table if not exists public.settings (
  id             int primary key default 1 check (id = 1),
  orders_open    boolean not null default true,
  notice         text not null default '',
  whatsapp       text not null default '',
  free_from      int check (free_from is null or free_from >= 0),
  delivery_eta   text not null default '35 a 45 min',
  pickup_eta     text not null default '20 min',
  alias          text not null default '',
  holder         text not null default '',
  address_street text not null default '',
  address_city   text not null default '',
  maps_url       text not null default '',
  instagram      text not null default '',
  schedule       jsonb not null default '{}'::jsonb,
  updated_at     timestamptz not null default now()
);

create table if not exists public.categories (
  id       text primary key,
  name     text not null,
  note     text not null default '',
  layout   text not null default 'compact' check (layout in ('full', 'compact')),
  position int not null default 0
);

create table if not exists public.products (
  id            text primary key,
  category_id   text not null references public.categories (id) on update cascade,
  name          text not null,
  description   text not null default '',
  price         int not null check (price >= 0),
  tag           text not null default '',
  sold_out      boolean not null default false,
  visible       boolean not null default true,
  image_url     text not null default '',
  variant_label text not null default '',
  position      int not null default 0,
  updated_at    timestamptz not null default now()
);

-- Opciones de un producto (tamaño, sabor…). `slug` es el id que usa la página.
create table if not exists public.variants (
  id         bigint generated always as identity primary key,
  product_id text not null references public.products (id) on delete cascade,
  slug       text not null,
  name       text not null,
  delta      int not null default 0,
  patties    int check (patties is null or patties between 1 and 5),
  sold_out   boolean not null default false,
  position   int not null default 0,
  unique (product_id, slug)
);

create table if not exists public.zones (
  id       text primary key,
  name     text not null,
  fee      int not null default 0 check (fee >= 0),
  active   boolean not null default true,
  position int not null default 0
);

-- Personal con acceso al panel. Los usuarios se crean en Authentication.
create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role    text not null check (role in ('admin', 'cocina')),
  name    text not null default ''
);

create table if not exists public.orders (
  id            bigint generated always as identity primary key,
  number        text not null unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  status        text not null default 'Nuevo'
                check (status in ('Nuevo', 'En preparación', 'Listo', 'Entregado', 'Cancelado')),
  customer_name text not null,
  phone         text not null,
  mode          text not null check (mode in ('delivery', 'pickup')),
  zone_id       text,
  zone_name     text not null default '',
  address       text not null default '',
  reference     text not null default '',
  payment       text not null default '',
  cash_amount   text not null default '',
  notes         text not null default '',
  subtotal      int not null,
  delivery_fee  int not null,
  total         int not null,
  client_total  int,
  system_notes  text not null default ''
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_phone_idx on public.orders (phone, created_at desc);

create table if not exists public.order_items (
  id           bigint generated always as identity primary key,
  order_id     bigint not null references public.orders (id) on delete cascade,
  product_id   text not null,
  product_name text not null,
  variant_name text not null default '',
  qty          int not null check (qty > 0),
  unit_price   int not null,
  subtotal     int not null
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- Nadie accede a las tablas directamente: RLS activado y sin políticas.
alter table public.settings    enable row level security;
alter table public.categories  enable row level security;
alter table public.products    enable row level security;
alter table public.variants    enable row level security;
alter table public.zones       enable row level security;
alter table public.staff       enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

revoke all on public.settings, public.categories, public.products, public.variants,
              public.zones, public.staff, public.orders, public.order_items
  from anon, authenticated;
