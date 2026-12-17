-- =====================================================================
-- EXPLO · Migración 0008 · Datos de las áreas que vienen de apps con "archivo de datos"
-- (Coordinación: cuadrante de turnos; EPIS: EPIs y PRL)
--
-- Esas apps guardaban todo en un archivo JSON (en OneDrive) o en el navegador.
-- Ahora ese "archivo" es una fila de area_documentos, y sus copias diarias
-- van a area_copias. Ver con permiso 'ver' del área; guardar con 'editar'.
-- Solo añade: no toca nada de lo que ya existe.
-- =====================================================================

create table if not exists area_documentos (
  area_id       text not null references areas(id),
  clave         text not null,
  datos         jsonb,
  guardado_en   timestamptz not null default now(),
  guardado_por  uuid default auth.uid(),
  primary key (area_id, clave)
);

create table if not exists area_copias (
  area_id     text not null references areas(id),
  nombre      text not null,
  contenido   jsonb,
  creado_en   timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  primary key (area_id, nombre)
);

alter table area_documentos enable row level security;
alter table area_copias enable row level security;

drop policy if exists lectura on area_documentos;
create policy lectura on area_documentos for select to authenticated using (tiene_area(area_id));
drop policy if exists alta on area_documentos;
create policy alta on area_documentos for insert to authenticated with check (tiene_area(area_id, 'editar'));
drop policy if exists edicion on area_documentos;
create policy edicion on area_documentos for update to authenticated
  using (tiene_area(area_id, 'editar')) with check (tiene_area(area_id, 'editar'));

drop policy if exists lectura on area_copias;
create policy lectura on area_copias for select to authenticated using (tiene_area(area_id));
drop policy if exists alta on area_copias;
create policy alta on area_copias for insert to authenticated with check (tiene_area(area_id, 'editar'));
drop policy if exists edicion on area_copias;
create policy edicion on area_copias for update to authenticated
  using (tiene_area(area_id, 'editar')) with check (tiene_area(area_id, 'editar'));
drop policy if exists borrado on area_copias;
create policy borrado on area_copias for delete to authenticated using (tiene_area(area_id, 'editar'));

grant select, insert, update on area_documentos to authenticated;
grant select, insert, update, delete on area_copias to authenticated;
grant all on area_documentos, area_copias to service_role;

-- Cada vez que se guarda, se registra quién y cuándo (sin copiar todo el contenido al historial)
create or replace function fn_area_documentos_firma() returns trigger
language plpgsql as $fn$
begin
  new.guardado_en = now();
  new.guardado_por = auth.uid();
  return new;
end
$fn$;
drop trigger if exists trg_firma on area_documentos;
create trigger trg_firma before insert or update on area_documentos
  for each row execute function fn_area_documentos_firma();

select 'Documentos de área preparados' as resultado,
  (select count(*) from information_schema.tables where table_name in ('area_documentos','area_copias')) as tablas;
