-- =====================================================================
-- EXPLO · Migración 0007 · Área MACS (mantenimiento, alquileres, compras y servicios)
--
-- Tablas de la app MACS (antes mfr-gastos, en un Supabase personal) con el
-- prefijo macs_ para no chocar con las de EXPLO. Mismas columnas que la app
-- original, de modo que los datos se copian tal cual (con sus mismos id).
-- Archivos adjuntos: almacenamiento privado "macs".
--
-- Acceso: ver con permiso 'ver' en el área MACS; dar de alta, modificar y
-- borrar con permiso 'editar'. El administrador puede todo.
-- Solo añade: no toca nada de lo que ya existe.
-- =====================================================================

create table if not exists macs_gastos (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null check (tipo in ('mantenimiento','alquiler','compra')),
  fecha_envio      date,
  fecha_recepcion  date,
  ano              int,
  mes              text,
  code             text,
  elemento         text,
  descripcion      text,
  averia           text,
  produccion       text,
  proveedor        text,
  coste            numeric,
  refact           numeric,
  albaran_num      text,
  factura_num      text,
  num_pedido       text,
  nombre_pedido    text,
  dingo            boolean not null default false,
  notas            text,
  created_at       timestamptz not null default now(),
  created_by       uuid default auth.uid(),
  unique (tipo, num_pedido, code, descripcion)
);
create index if not exists macs_gastos_tipo_fecha on macs_gastos (tipo, fecha_envio desc);
create index if not exists macs_gastos_pedido on macs_gastos (num_pedido);

create table if not exists macs_documentos (
  id              uuid primary key default gen_random_uuid(),
  gasto_id        uuid references macs_gastos(id) on delete cascade,
  tipo            text,
  nombre_archivo  text,
  storage_path    text,
  url             text,
  created_at      timestamptz not null default now()
);
create index if not exists macs_documentos_gasto on macs_documentos (gasto_id);

create table if not exists macs_pedidos (
  id             uuid primary key default gen_random_uuid(),
  num_pedido     text not null unique,
  nombre_pedido  text,
  nota           text,
  created_at     timestamptz not null default now()
);

create table if not exists macs_pedido_docs (
  id              uuid primary key default gen_random_uuid(),
  num_pedido      text not null,
  tipo            text,
  nombre_archivo  text,
  storage_path    text,
  created_at      timestamptz not null default now()
);
create index if not exists macs_pedido_docs_pedido on macs_pedido_docs (num_pedido);

create table if not exists macs_config (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null,          -- proveedor, produccion, elemento
  nombre      text not null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Seguridad
-- ---------------------------------------------------------------------
do $do$
declare t text;
begin
  foreach t in array array['macs_gastos','macs_documentos','macs_pedidos','macs_pedido_docs','macs_config'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists lectura on %I', t);
    execute format('drop policy if exists alta on %I', t);
    execute format('drop policy if exists edicion on %I', t);
    execute format('drop policy if exists borrado on %I', t);
    execute format('create policy lectura on %I for select to authenticated using (tiene_area(''macs''))', t);
    execute format('create policy alta on %I for insert to authenticated with check (tiene_area(''macs'',''editar''))', t);
    execute format('create policy edicion on %I for update to authenticated using (tiene_area(''macs'',''editar'')) with check (tiene_area(''macs'',''editar''))', t);
    execute format('create policy borrado on %I for delete to authenticated using (tiene_area(''macs'',''editar''))', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('drop trigger if exists trg_historial on %I', t);
    execute format('create trigger trg_historial after insert or update or delete on %I for each row execute function fn_historial()', t);
  end loop;
end
$do$;

-- ---------------------------------------------------------------------
-- Archivos adjuntos (privado)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('macs', 'macs', false)
on conflict (id) do nothing;

drop policy if exists "macs lectura archivos" on storage.objects;
create policy "macs lectura archivos" on storage.objects for select to authenticated
  using (bucket_id = 'macs' and tiene_area('macs'));
drop policy if exists "macs subida archivos" on storage.objects;
create policy "macs subida archivos" on storage.objects for insert to authenticated
  with check (bucket_id = 'macs' and tiene_area('macs','editar'));
drop policy if exists "macs cambio archivos" on storage.objects;
create policy "macs cambio archivos" on storage.objects for update to authenticated
  using (bucket_id = 'macs' and tiene_area('macs','editar'));
drop policy if exists "macs borrado archivos" on storage.objects;
create policy "macs borrado archivos" on storage.objects for delete to authenticated
  using (bucket_id = 'macs' and tiene_area('macs','editar'));

select 'MACS preparado' as resultado,
  (select count(*) from information_schema.tables where table_name like 'macs\_%') as tablas,
  (select count(*) from storage.buckets where id = 'macs') as almacen;
