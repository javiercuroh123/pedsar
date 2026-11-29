-- =====================================================================
-- PEDSAR · HU-32 · Cupones asignados a cursos específicos
-- Sin cursos asignados el cupón vale para todos; con cursos, solo para esos.
-- registrar_matricula lo verifica y cupon_cursos solo lo ve el administrador.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create schema pruebas;
create function pruebas.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario, 'role', 'authenticated')::text, true);
end $$;
create function pruebas.como_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant usage on schema pruebas to anon, authenticated;
grant execute on all functions in schema pruebas to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1500000-0000-4000-8000-000000000001', 'ana15@pedsar.test',   '{"nombres":"Ana","apellidos":"Quispe"}'),
  ('a1500000-0000-4000-8000-000000000002', 'beto15@pedsar.test',  '{"nombres":"Beto","apellidos":"Paz"}'),
  ('a1500000-0000-4000-8000-000000000003', 'admin15@pedsar.test', '{"nombres":"Admin","apellidos":"PEDSAR"}');
update public.perfiles set rol = 'administrador' where id = 'a1500000-0000-4000-8000-000000000003';
insert into public.cursos (id, slug, titulo, precio, estado) values
  ('c1500000-0000-4000-8000-000000000001', 'prueba-cupon-excel', 'Excel 15', 150, 'PUBLICADO'),
  ('c1500000-0000-4000-8000-000000000002', 'prueba-cupon-python', 'Python 15', 150, 'PUBLICADO');
insert into public.cupones (id, codigo, porcentaje_descuento, fecha_vigencia) overriding system value values
  (91501, 'SOLOEXCEL15', 20, '2999-12-31'),
  (91502, 'TODOS15', 10, '2999-12-31');
insert into public.cupon_cursos (cupon_id, curso_id) values (91501, 'c1500000-0000-4000-8000-000000000001');

select throws_ok(
  $$select * from public.registrar_matricula('a1500000-0000-4000-8000-000000000001', 'c1500000-0000-4000-8000-000000000002', 'YAPE', 'soloexcel15', 120, '{"tipo":"BOLETA"}')$$,
  '22023', 'El cupón no aplica a este curso. Revisa el importe antes de inscribirte.',
  'Un cupón asignado a Excel no se acepta en Python');
select is((select count(*)::int from public.inscripciones where estudiante_id = 'a1500000-0000-4000-8000-000000000001'), 0,
  'El rechazo no deja una inscripción a medias');
select is(
  (select monto from public.registrar_matricula('a1500000-0000-4000-8000-000000000001', 'c1500000-0000-4000-8000-000000000001', 'YAPE', 'SOLOEXCEL15', 120, '{"tipo":"BOLETA"}')),
  120.00::numeric, 'En su curso el cupón se aplica (S/ 150 − 20 %)');
select is(
  (select cupon_id from public.registrar_matricula('a1500000-0000-4000-8000-000000000002', 'c1500000-0000-4000-8000-000000000002', 'PLIN', 'TODOS15', 135, '{"tipo":"BOLETA"}')),
  91502::bigint, 'Un cupón sin cursos asignados vale para cualquier curso');

select pruebas.como('a1500000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.cupon_cursos), 0, 'Un estudiante no ve a qué cursos aplica cada cupón');
select throws_ok($$insert into public.cupon_cursos (cupon_id, curso_id) values (91502, 'c1500000-0000-4000-8000-000000000001')$$,
  '42501', null, 'Un estudiante no puede asignar cupones a cursos');
select pruebas.como('a1500000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.cupon_cursos where cupon_id = 91501), 1, 'El administrador ve las asignaciones');
select pruebas.como_postgres();

delete from public.cupones where id = 91501;
select is((select count(*)::int from public.cupon_cursos where cupon_id = 91501), 0, 'Al borrar el cupón se borran sus asignaciones');

select * from finish();
rollback;
