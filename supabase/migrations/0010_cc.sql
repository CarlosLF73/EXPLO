-- =====================================================================
-- EXPLO · Migración 0010 · Área CC (control de coberturas / viajes)
--
-- La app venía de Firebase (proyecto personal control-viajes). Para no
-- reescribirla, guarda cada documento tal cual en cc_docs:
--   coleccion = 'viajes', 'personal', 'programas', 'secciones', 'usuarios',
--               'ofertasViaje', 'rotacion' o 'viajes/<id>/jornadas'
-- Ver con permiso 'ver' del área CC; cambiar con 'editar'.
-- Solo añade: no toca nada de lo que ya existe.
-- =====================================================================

create table if not exists cc_docs (
  coleccion   text not null,
  id          text not null,
  datos       jsonb not null default '{}',
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  primary key (coleccion, id)
);
create index if not exists cc_docs_datos on cc_docs using gin (datos jsonb_path_ops);

alter table cc_docs enable row level security;
drop policy if exists lectura on cc_docs;
create policy lectura on cc_docs for select to authenticated using (tiene_area('cc'));
drop policy if exists alta on cc_docs;
create policy alta on cc_docs for insert to authenticated with check (tiene_area('cc','editar'));
drop policy if exists edicion on cc_docs;
create policy edicion on cc_docs for update to authenticated
  using (tiene_area('cc','editar')) with check (tiene_area('cc','editar'));
drop policy if exists borrado on cc_docs;
create policy borrado on cc_docs for delete to authenticated using (tiene_area('cc','editar'));

grant select, insert, update, delete on cc_docs to authenticated;
grant all on cc_docs to service_role;

select 'CC preparado' as resultado,
  (select count(*) from information_schema.tables where table_name = 'cc_docs') as tablas;
