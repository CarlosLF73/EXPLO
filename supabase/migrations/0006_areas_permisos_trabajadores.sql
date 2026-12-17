-- =====================================================================
-- EXPLO · Migración 0006 · Áreas de trabajo, permisos y base común de trabajadores
--
-- La app pasa a tener varias áreas (EXPLO, Coordinación, MACS, CC, HS, EPIS)
-- y una base de datos de PERSONAL común a todas.
--
-- Esta migración SOLO AÑADE: no renombra ni borra nada y no cambia las reglas
-- de las tablas que ya existen, así que la versión publicada sigue funcionando.
--
-- Base común de trabajadores
--   La tabla `operadores` pasa a ser la ficha única de cada trabajador
--   (se mantiene el nombre para no romper la versión publicada). Se le añaden
--   puesto, categoría, departamento y nº de empleado, y la tabla
--   `trabajador_areas` dice en qué áreas está cada uno y con qué papel
--   (p. ej. HS → miembro del comité con su cupo; CC → personal de viajes).
--   Para leerla con nombre claro existe la vista `trabajadores`.
--
-- Permisos
--   `usuario_areas` dice a qué áreas entra cada USUARIO de la app y con qué
--   nivel ('ver' o 'editar'). El administrador entra en todo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Áreas
-- ---------------------------------------------------------------------
create table if not exists areas (
  id      text primary key,          -- explo, coordinacion, macs, cc, hs, epis, personal
  nombre  text not null,
  orden   int  not null default 0
);

insert into areas (id, nombre, orden) values
  ('explo',        'EXPLO',         1),
  ('coordinacion', 'Coordinación',  2),
  ('macs',         'MACS',          3),
  ('cc',           'CC',            4),
  ('hs',           'HS',            5),
  ('epis',         'EPIS',          6),
  ('personal',     'Personal',      7)
on conflict (id) do update set nombre = excluded.nombre, orden = excluded.orden;

-- ---------------------------------------------------------------------
-- 2. Permisos de los usuarios por área
-- ---------------------------------------------------------------------
create table if not exists usuario_areas (
  usuario_id  uuid not null references perfiles(id) on delete cascade,
  area_id     text not null references areas(id) on delete cascade,
  nivel       text not null default 'ver' check (nivel in ('ver','editar')),
  created_at  timestamptz not null default now(),
  primary key (usuario_id, area_id)
);

-- ¿Puede el usuario conectado entrar en el área? (con nivel mínimo)
create or replace function tiene_area(p_area text, p_nivel text default 'ver') returns boolean
language sql stable security definer set search_path = public as $fn$
  select es_admin() or exists (
    select 1 from usuario_areas ua join perfiles p on p.id = ua.usuario_id
    where ua.usuario_id = auth.uid() and p.activo and ua.area_id = p_area
      and (p_nivel = 'ver' or ua.nivel = 'editar')
  );
$fn$;

-- Los usuarios que ya usan la app conservan su acceso a EXPLO
insert into usuario_areas (usuario_id, area_id, nivel)
select id, 'explo', 'editar' from perfiles where activo and rol <> 'admin'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 3. Base común de trabajadores
-- ---------------------------------------------------------------------
alter table operadores add column if not exists num_empleado  text;
alter table operadores add column if not exists puesto        text;   -- operador de cámara, coordinador, técnico…
alter table operadores add column if not exists categoria     text;   -- categoría de convenio
alter table operadores add column if not exists departamento  text;   -- EXPLO, A3C, L6C…
alter table operadores add column if not exists empresa       text default 'Liquid Media';

comment on table operadores is
  'Ficha única de cada trabajador, común a todas las áreas (vista legible: trabajadores).';

-- Usuario de la app que corresponde al trabajador (si tiene)
alter table perfiles add column if not exists trabajador_id uuid references operadores(id) on delete set null;

-- En qué áreas está cada trabajador y con qué papel
create table if not exists trabajador_areas (
  trabajador_id  uuid not null references operadores(id) on delete cascade,
  area_id        text not null references areas(id) on delete cascade,
  papel          text,                        -- p. ej. 'miembro comité', 'operador', 'coordinador'
  datos          jsonb not null default '{}', -- datos propios del área (p. ej. HS: {"cupo_mensual": 20})
  desde          date default current_date,
  hasta          date,
  created_at     timestamptz not null default now(),
  primary key (trabajador_id, area_id)
);

-- Los operadores que ya existen están en EXPLO
insert into trabajador_areas (trabajador_id, area_id, papel)
select id, 'explo', 'operador' from operadores
on conflict do nothing;

update operadores set puesto = 'Operador de cámara' where puesto is null;

create or replace view trabajadores with (security_invoker = true) as
select o.*,
  coalesce((select array_agg(ta.area_id order by a.orden)
            from trabajador_areas ta join areas a on a.id = ta.area_id
            where ta.trabajador_id = o.id and (ta.hasta is null or ta.hasta >= current_date)), '{}') as areas
from operadores o;

-- ---------------------------------------------------------------------
-- 4. Seguridad
-- ---------------------------------------------------------------------
alter table areas enable row level security;
drop policy if exists lectura on areas;
create policy lectura on areas for select to authenticated using (es_usuario_activo());
drop policy if exists admin on areas;
create policy admin on areas for all to authenticated using (es_admin()) with check (es_admin());

alter table usuario_areas enable row level security;
drop policy if exists lectura on usuario_areas;
create policy lectura on usuario_areas for select to authenticated using (usuario_id = auth.uid() or es_admin());
drop policy if exists admin on usuario_areas;
create policy admin on usuario_areas for all to authenticated using (es_admin()) with check (es_admin());

alter table trabajador_areas enable row level security;
drop policy if exists lectura on trabajador_areas;
create policy lectura on trabajador_areas for select to authenticated using (es_usuario_activo());
drop policy if exists alta on trabajador_areas;
create policy alta on trabajador_areas for insert to authenticated
  with check (tiene_area('personal','editar') or tiene_area(area_id,'editar'));
drop policy if exists edicion on trabajador_areas;
create policy edicion on trabajador_areas for update to authenticated
  using (tiene_area('personal','editar') or tiene_area(area_id,'editar'))
  with check (tiene_area('personal','editar') or tiene_area(area_id,'editar'));
drop policy if exists borrado on trabajador_areas;
create policy borrado on trabajador_areas for delete to authenticated
  using (tiene_area('personal','editar') or tiene_area(area_id,'editar'));

grant select on areas, trabajadores to authenticated;
grant select, insert, update, delete on usuario_areas, trabajador_areas to authenticated;
grant all on areas, usuario_areas, trabajador_areas to service_role;
grant select on trabajadores to service_role;
grant execute on function tiene_area(text, text) to authenticated, service_role;

-- Histórico de cambios en permisos y en áreas de trabajadores
drop trigger if exists trg_historial on usuario_areas;
create trigger trg_historial after insert or update or delete on usuario_areas
  for each row execute function fn_historial();
drop trigger if exists trg_historial on trabajador_areas;
create trigger trg_historial after insert or update or delete on trabajador_areas
  for each row execute function fn_historial();

-- ---------------------------------------------------------------------
-- PENDIENTE para cuando la versión nueva sustituya a la publicada:
-- cerrar las tablas de EXPLO a quien no tenga el área 'explo'
-- (cambiar es_usuario_activo() por tiene_area('explo') en sus reglas).
-- No se hace ahora para no cortar el acceso desde la versión publicada.
-- ---------------------------------------------------------------------
