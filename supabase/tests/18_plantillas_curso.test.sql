-- =====================================================================
-- PEDSAR · HU-53 · Plantillas de cursos reutilizables
-- La biblioteca la ven instructores y administradores; cada quien crea las
-- suyas y solo el autor o el administrador las borran.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create schema pruebas;
create function pruebas.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario, 'role', 'authenticated')::text, true);
end $$;
grant usage on schema pruebas to anon, authenticated;
grant execute on all functions in schema pruebas to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1800000-0000-4000-8000-000000000001', 'luis18@pedsar.test',  '{"nombres":"Luis","apellidos":"Ramos"}'),
  ('a1800000-0000-4000-8000-000000000002', 'rosa18@pedsar.test',  '{"nombres":"Rosa","apellidos":"Vega"}'),
  ('a1800000-0000-4000-8000-000000000003', 'ana18@pedsar.test',   '{"nombres":"Ana","apellidos":"Quispe"}'),
  ('a1800000-0000-4000-8000-000000000004', 'admin18@pedsar.test', '{"nombres":"Admin","apellidos":"PEDSAR"}');
update public.perfiles set rol = 'instructor' where id in ('a1800000-0000-4000-8000-000000000001', 'a1800000-0000-4000-8000-000000000002');
update public.perfiles set rol = 'administrador' where id = 'a1800000-0000-4000-8000-000000000004';

select pruebas.como('a1800000-0000-4000-8000-000000000001');
select lives_ok($$insert into public.plantillas_curso (nombre, estructura) values ('Excel 18', '[{"titulo":"Fórmulas","orden":1,"contenidos":[]}]')$$,
  'El instructor guarda una plantilla (autor = él por defecto)');
select throws_ok($$insert into public.plantillas_curso (nombre, autor_id) values ('Ajena', 'a1800000-0000-4000-8000-000000000002')$$,
  '42501', null, 'No puede guardarla a nombre de otro');
select throws_ok($$insert into public.plantillas_curso (nombre, estructura) values ('Mala', '{"no":"lista"}')$$,
  '23514', null, 'La estructura debe ser una lista');

select pruebas.como('a1800000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.plantillas_curso where nombre = 'Excel 18'), 1, 'Otro instructor ve la plantilla');
with b as (delete from public.plantillas_curso where nombre = 'Excel 18' returning 1)
select is((select count(*)::int from b), 0, 'Pero no puede borrarla');

select pruebas.como('a1800000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.plantillas_curso), 0, 'El estudiante no ve plantillas');
select throws_ok($$insert into public.plantillas_curso (nombre) values ('De estudiante')$$, '42501', null, 'El estudiante no crea plantillas');

select pruebas.como('a1800000-0000-4000-8000-000000000004');
with b as (delete from public.plantillas_curso where nombre = 'Excel 18' returning 1)
select is((select count(*)::int from b), 1, 'El administrador sí la borra');

select pruebas.como('a1800000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.plantillas_curso where nombre = 'Excel 18'), 0, 'La plantilla ya no existe');

select * from finish();
rollback;
