-- =====================================================================
-- PEDSAR · HU-61 · Notas personales en los videos
--         HU-27 · Tiempo de visualización
-- Las notas son privadas y solo se crean en cursos donde se está inscrito.
-- La visualización se suma por la RPC (máx. 120 s por llamada) y la ven el
-- estudiante, el instructor del curso y el administrador.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create schema pruebas;
create function pruebas.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario, 'role', 'authenticated')::text, true);
end $$;
grant usage on schema pruebas to anon, authenticated;
grant execute on all functions in schema pruebas to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2000000-0000-4000-8000-000000000001', 'ana20@pedsar.test',   '{"nombres":"Ana","apellidos":"Quispe"}'),
  ('a2000000-0000-4000-8000-000000000002', 'beto20@pedsar.test',  '{"nombres":"Beto","apellidos":"Paz"}'),
  ('a2000000-0000-4000-8000-000000000003', 'luis20@pedsar.test',  '{"nombres":"Luis","apellidos":"Ramos"}');
update public.perfiles set rol = 'instructor' where id = 'a2000000-0000-4000-8000-000000000003';
insert into public.cursos (id, slug, titulo, precio, duracion_horas, estado, instructor_id) values
  ('c2000000-0000-4000-8000-000000000001', 'prueba-notas-20', 'Excel 20', 150, 24, 'PUBLICADO', 'a2000000-0000-4000-8000-000000000003');
insert into public.modulos (id, curso_id, titulo, orden) overriding system value values (920001, 'c2000000-0000-4000-8000-000000000001', 'Módulo 1', 1);
insert into public.contenidos (id, modulo_id, titulo, tipo, url_archivo, orden) overriding system value values
  (920001, 920001, 'Video 1', 'VIDEO', 'videos/v1.mp4', 1);
insert into public.inscripciones (id, estudiante_id, curso_id, estado) values
  ('e2000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'CONFIRMADA');

-- HU-61 · Notas
select pruebas.como('a2000000-0000-4000-8000-000000000001');
select lives_ok($$insert into public.notas_video (contenido_id, segundo, texto) values (920001, 95, 'Fórmula clave')$$,
  'La inscrita guarda una nota en el minuto del video');
select throws_ok($$insert into public.notas_video (contenido_id, segundo, texto) values (920001, -1, 'x')$$,
  '23514', null, 'El segundo no puede ser negativo');
select throws_ok($$insert into public.notas_video (contenido_id, segundo, texto, estudiante_id) values (920001, 1, 'x', 'a2000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'No puede guardarla a nombre de otra persona');

select pruebas.como('a2000000-0000-4000-8000-000000000002');
select throws_ok($$insert into public.notas_video (contenido_id, segundo, texto) values (920001, 5, 'Sin inscribirme')$$,
  '42501', null, 'Sin inscripción no se guardan notas');
select is((select count(*)::int from public.notas_video), 0, 'Las notas de otra persona no se ven');

select pruebas.como('a2000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.notas_video), 0, 'Ni el instructor ve las notas: son privadas');

-- HU-27 · Visualización
select pruebas.como('a2000000-0000-4000-8000-000000000001');
select lives_ok($$select public.registrar_visualizacion(920001, 30)$$, 'Se registran segundos vistos');
select public.registrar_visualizacion(920001, 500);
select public.registrar_visualizacion(920001, -20);
select is((select segundos from public.visualizaciones where inscripcion_id = 'e2000000-0000-4000-8000-000000000001'), 150,
  'Se acumulan como mucho 120 s por llamada y los negativos no restan');
select throws_ok($$insert into public.visualizaciones (inscripcion_id, contenido_id, segundos) values ('e2000000-0000-4000-8000-000000000001', 920001, 9999)$$,
  '42501', null, 'No se puede escribir directamente en la tabla');

select pruebas.como('a2000000-0000-4000-8000-000000000002');
select public.registrar_visualizacion(920001, 30);
select is((select count(*)::int from public.visualizaciones), 0, 'Sin inscripción no se registra nada y no se ve lo ajeno');

select pruebas.como('a2000000-0000-4000-8000-000000000003');
select is((select segundos from public.visualizaciones where contenido_id = 920001), 150, 'El instructor del curso ve el tiempo de sus estudiantes');

select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$select public.registrar_visualizacion(920001, 30)$$, '42501', null, 'Un visitante no puede registrar visualizaciones');
select is((select count(*)::int from public.notas_video), 0, 'Las notas no son públicas');
reset role;

select * from finish();
rollback;
