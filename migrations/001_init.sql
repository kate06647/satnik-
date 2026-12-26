create table if not exists user_items (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists catalog_overlays (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists hidden_catalog_ids (
  id text primary key,
  hidden_at timestamptz not null default now()
);

create table if not exists outfits (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists wishlist (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists custom_cats (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
