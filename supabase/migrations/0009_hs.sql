-- =====================================================================
-- EXPLO · Migración 0009 · Área HS (horas sindicales del comité)
--
-- Antes en Firebase (proyecto personal horas-sindicales): colecciones
-- workers y entries. Ahora tablas hs_miembros y hs_anotaciones, con las
-- mismas reglas: cupo mensual por miembro y cesiones entre compañeros.
--
-- Acceso: ver con permiso 'ver' del área HS; anotar con 'editar';
-- dar de alta o cambiar miembros del comité, solo administrador.
-- Solo añade: no toca nada de lo que ya existe.
-- =====================================================================

create table if not exists hs_miembros (
  id             text primary key,                 -- w01, w02… (mismos id que en Firebase)
  nombre         text not null,
  cupo           numeric not null default 20,      -- horas al mes
  activo         boolean not null default true,
  orden          int,
  trabajador_id  uuid references operadores(id) on delete set null,  -- ficha en la base común
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists hs_anotaciones (
  id               uuid primary key default gen_random_uuid(),
  miembro_id       text not null,                  -- id del miembro (w01…); sin clave foránea para no perder anotaciones antiguas
  miembro_nombre   text,
  fecha            date not null,
  mes              text not null check (mes ~ '^[0-9]{4}-[0-9]{2}$'),
  inicio           text not null,
  fin              text not null,
  horas            numeric not null check (horas > 0 and horas <= 24),
  origen           jsonb not null default '[]',    -- [{workerId, hours}] de quién salen las horas
  origen_ids       text[] not null default '{}',
  nota             text,
  sobre_limite     boolean not null default false,
  creado_por       uuid default auth.uid(),
  creado_por_nombre text,
  editado_por      uuid,
  editado_por_nombre text,
  firebase_id      text unique,                    -- id en Firebase (importación)
  created_at       timestamptz not null default now(),
  updated_at       timestamptz
);
create index if not exists hs_anotaciones_mes on hs_anotaciones (mes);

alter table hs_miembros enable row level security;
alter table hs_anotaciones enable row level security;

drop policy if exists lectura on hs_miembros;
create policy lectura on hs_miembros for select to authenticated using (tiene_area('hs'));
drop policy if exists admin on hs_miembros;
create policy admin on hs_miembros for all to authenticated using (es_admin()) with check (es_admin());

drop policy if exists lectura on hs_anotaciones;
create policy lectura on hs_anotaciones for select to authenticated using (tiene_area('hs'));
drop policy if exists alta on hs_anotaciones;
create policy alta on hs_anotaciones for insert to authenticated with check (tiene_area('hs','editar'));
drop policy if exists edicion on hs_anotaciones;
create policy edicion on hs_anotaciones for update to authenticated
  using (tiene_area('hs','editar')) with check (tiene_area('hs','editar'));
drop policy if exists borrado on hs_anotaciones;
create policy borrado on hs_anotaciones for delete to authenticated using (tiene_area('hs','editar'));

grant select, insert, update, delete on hs_miembros, hs_anotaciones to authenticated;
grant all on hs_miembros, hs_anotaciones to service_role;

drop trigger if exists trg_historial on hs_anotaciones;
create trigger trg_historial after insert or update or delete on hs_anotaciones
  for each row execute function fn_historial();
drop trigger if exists trg_historial on hs_miembros;
create trigger trg_historial after insert or update or delete on hs_miembros
  for each row execute function fn_historial();
drop trigger if exists trg_updated_at on hs_miembros;
create trigger trg_updated_at before update on hs_miembros
  for each row execute function fn_updated_at();

-- Cambios en directo (como Firebase): quien tenga HS abierto ve al momento lo que anotan otros
do $do$
begin
  begin
    alter publication supabase_realtime add table hs_anotaciones;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table hs_miembros;
  exception when duplicate_object then null;
  end;
end
$do$;

select 'HS preparado' as resultado,
  (select count(*) from information_schema.tables where table_name in ('hs_miembros','hs_anotaciones')) as tablas;
