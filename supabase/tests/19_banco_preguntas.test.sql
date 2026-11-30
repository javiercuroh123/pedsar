-- =====================================================================
-- PEDSAR · HU-57 · Banco de preguntas reutilizable
-- Cada instructor ve y gestiona solo su banco; el administrador, todos;
-- el estudiante no tiene acceso. Las opciones y la correcta se validan.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create schema pruebas;
create function pruebas.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario, 'role', 'authenticated')::text, true);
end $$;
grant usage on schema pruebas to anon, authenticated;
grant execute on all functions in schema pruebas to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1900000-0000-4000-8000-000000000001', 'luis19@pedsar.test',  '{"nombres":"Luis","apellidos":"Ramos"}'),
  ('a1900000-0000-4000-8000-000000000002', 'rosa19@pedsar.test',  '{"nombres":"Rosa","apellidos":"Vega"}'),
  ('a1900000-0000-4000-8000-000000000003', 'ana19@pedsar.test',   '{"nombres":"Ana","apellidos":"Quispe"}'),
  ('a1900000-0000-4000-8000-000000000004', 'admin19@pedsar.test', '{"nombres":"Admin","apellidos":"PEDSAR"}');
update public.perfiles set rol = 'instructor' where id in ('a1900000-0000-4000-8000-000000000001', 'a1900000-0000-4000-8000-000000000002');
update public.perfiles set rol = 'administrador' where id = 'a1900000-0000-4000-8000-000000000004';

select pruebas.como('a1900000-0000-4000-8000-000000000001');
select lives_ok($$insert into public.banco_preguntas (categoria, enunciado, opciones, correcta) values ('Excel', '¿Función que suma?', '["SUMA","CONTAR"]', 0)$$,
  'El instructor agrega una pregunta a su banco');
select throws_ok($$insert into public.banco_preguntas (categoria, enunciado, opciones, correcta) values ('Excel', '¿Una sola opción?', '["SUMA"]', 0)$$,
  '23514', null, 'Se exigen al menos 2 opciones');
select throws_ok($$insert into public.banco_preguntas (categoria, enunciado, opciones, correcta) values ('Excel', '¿Correcta fuera de rango?', '["A","B"]', 2)$$,
  '23514', null, 'La correcta debe ser una de las opciones');
select throws_ok($$insert into public.banco_preguntas (categoria, enunciado, opciones, correcta, autor_id) values ('Excel', '¿Ajena?', '["A","B"]', 0, 'a1900000-0000-4000-8000-000000000002')$$,
  '42501', null, 'No puede agregarla al banco de otro');

select pruebas.como('a1900000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.banco_preguntas), 0, 'Otro instructor no ve el banco ajeno');
with b as (update public.banco_preguntas set enunciado = 'Cambiada' returning 1)
select is((select count(*)::int from b), 0, 'Ni puede editarlo');

select pruebas.como('a1900000-0000-4000-8000-000000000003');
select throws_ok($$insert into public.banco_preguntas (categoria, enunciado, opciones, correcta) values ('X', '¿De estudiante?', '["A","B"]', 0)$$,
  '42501', null, 'El estudiante no crea preguntas en el banco');

select pruebas.como('a1900000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.banco_preguntas where autor_id = 'a1900000-0000-4000-8000-000000000001'), 1, 'El administrador ve los bancos de todos');

select pruebas.como('a1900000-0000-4000-8000-000000000001');
update public.banco_preguntas set enunciado = '¿Qué función suma un rango?' where autor_id = auth.uid();
select ok((select actualizado_en >= creado_en from public.banco_preguntas where autor_id = auth.uid()), 'Al editar se actualiza la fecha');
with b as (delete from public.banco_preguntas where autor_id = auth.uid() returning 1)
select is((select count(*)::int from b), 1, 'El autor elimina su pregunta');

select * from finish();
rollback;
