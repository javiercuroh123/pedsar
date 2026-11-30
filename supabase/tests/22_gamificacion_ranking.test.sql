-- =====================================================================
-- PEDSAR · HU-35 · Puntos e insignias · HU-36 · Ranking semanal
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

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
  ('a2200000-0000-4000-8000-000000000001', 'ana22@pedsar.test',   '{"nombres":"Ana María","apellidos":"Quispe Rojas"}'),
  ('a2200000-0000-4000-8000-000000000002', 'beto22@pedsar.test',  '{"nombres":"Beto","apellidos":"Paz"}'),
  ('a2200000-0000-4000-8000-000000000003', 'carla22@pedsar.test', '{"nombres":"Carla","apellidos":"Díaz"}'),
  ('a2200000-0000-4000-8000-000000000004', 'dani22@pedsar.test',  '{"nombres":"Dani","apellidos":"Luna"}');
insert into public.cursos (id, slug, titulo, precio, duracion_horas, estado) values
  ('c2200000-0000-4000-8000-000000000001', 'prueba-ranking-22', 'Excel 22', 150, 24, 'PUBLICADO'),
  ('c2200000-0000-4000-8000-000000000002', 'prueba-ranking-22b', 'Word 22', 150, 24, 'PUBLICADO');
insert into public.modulos (id, curso_id, titulo, orden) overriding system value values (922001, 'c2200000-0000-4000-8000-000000000001', 'Módulo 1', 1);
insert into public.contenidos (id, modulo_id, titulo, tipo, url_archivo, orden) overriding system value values
  (922001, 922001, 'Lección 1', 'PDF', 'a.pdf', 1), (922002, 922001, 'Lección 2', 'PDF', 'b.pdf', 2);
insert into public.evaluaciones (id, curso_id, titulo, puntaje_total) overriding system value values
  (922001, 'c2200000-0000-4000-8000-000000000001', 'Parcial', 20), (922002, 'c2200000-0000-4000-8000-000000000001', 'Final', 20);
insert into public.sesiones (id, curso_id, fecha, hora_inicio) overriding system value values (922001, 'c2200000-0000-4000-8000-000000000001', current_date - 1, '19:00');
insert into public.inscripciones (id, estudiante_id, curso_id, estado) values
  ('e2200000-0000-4000-8000-000000000001', 'a2200000-0000-4000-8000-000000000001', 'c2200000-0000-4000-8000-000000000001', 'CONFIRMADA'),
  ('e2200000-0000-4000-8000-000000000002', 'a2200000-0000-4000-8000-000000000002', 'c2200000-0000-4000-8000-000000000001', 'CONFIRMADA'),
  ('e2200000-0000-4000-8000-000000000003', 'a2200000-0000-4000-8000-000000000003', 'c2200000-0000-4000-8000-000000000001', 'CONFIRMADA');

-- Ana: 2 lecciones, parcial 20/20 (aprobada y perfecta), final 10/20 (rendida), 1 asistencia y certificado con 100 %.
insert into public.contenidos_completados (inscripcion_id, contenido_id) values
  ('e2200000-0000-4000-8000-000000000001', 922001), ('e2200000-0000-4000-8000-000000000001', 922002);
insert into public.intentos_evaluacion (inscripcion_id, evaluacion_id, numero_intento, puntaje_obtenido) values
  ('e2200000-0000-4000-8000-000000000001', 922001, 1, 12), ('e2200000-0000-4000-8000-000000000001', 922001, 2, 20),
  ('e2200000-0000-4000-8000-000000000001', 922002, 1, 10);
insert into public.asistencias (inscripcion_id, sesion_id, estado) values ('e2200000-0000-4000-8000-000000000001', 922001, 'PRESENTE');
insert into public.certificados (inscripcion_id, codigo_unico, asistencia, nota_final) values ('e2200000-0000-4000-8000-000000000001', 'PED-2026-T22A0001', 100, 15);
-- Beto: 1 lección. Carla: 1 lección, pero se oculta del ranking.
insert into public.contenidos_completados (inscripcion_id, contenido_id) values
  ('e2200000-0000-4000-8000-000000000002', 922001), ('e2200000-0000-4000-8000-000000000003', 922001);
update public.perfiles set ranking_visible = false where id = 'a2200000-0000-4000-8000-000000000003';

select pruebas.como('a2200000-0000-4000-8000-000000000001');
select is((select puntos from public.mis_puntos() where curso_id = 'c2200000-0000-4000-8000-000000000001'), 2 * 10 + 20 + 5 + 5 + 100,
  'Puntos: 10 por lección, 20 por aprobada, 5 por rendida, 5 por asistencia y 100 por curso culminado');
select is((select evaluaciones_aprobadas || '/' || evaluaciones_rendidas from public.mis_puntos()), '1/2', 'Cuenta la mejor nota de cada evaluación');
select set_eq($$select codigo from public.insignias_obtenidas$$,
  array['PRIMERA_LECCION', 'EVALUACION_PERFECTA', 'PRIMER_CURSO', 'ASISTENCIA_PERFECTA'], 'Ana gana sus cuatro insignias');
select ok((select count(*) = 4 from public.notificaciones where mensaje like '¡Ganaste la insignia%'), 'Cada insignia se avisa una sola vez');
select throws_ok($$insert into public.insignias_obtenidas (estudiante_id, codigo) values (auth.uid(), 'CINCO_CURSOS')$$, '42501', null,
  'Nadie se otorga insignias a mano');

select pruebas.como('a2200000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.insignias_obtenidas), 1, 'Beto solo ve su insignia (la de primera lección)');

-- Ranking
select pruebas.como_postgres();
select privado.actualizar_ranking();
select pruebas.como('a2200000-0000-4000-8000-000000000002');
select results_eq($$select posicion, nombre, puntos, propio from public.ranking() where nombre in ('Ana Q.', 'Beto P.') order by posicion$$,
  $$values (1, 'Ana Q.', 150, false), (2, 'Beto P.', 10, true)$$, 'El ranking global ordena por puntos y abrevia los nombres');
select is((select count(*)::int from public.ranking() where nombre like 'Carla%'), 0, 'Quien se oculta no aparece en el ranking');
select is((select count(*)::int from public.ranking('c2200000-0000-4000-8000-000000000001')), 2, 'El inscrito ve el ranking de su curso');
select throws_ok($$select * from public.ranking('c2200000-0000-4000-8000-000000000002')$$, '42501', null, 'No ve el ranking de un curso ajeno');
select throws_ok($$select * from public.ranking_semanal$$, '42501', null, 'La tabla del ranking no se lee directamente');
select is((select count(*)::int from public.ranking(null, 1)), 2, 'Con límite 1 devuelve el primero y además la fila propia');

-- Empate: Dani se inscribe y completa una lección como Beto.
select pruebas.como_postgres();
insert into public.inscripciones (id, estudiante_id, curso_id, estado) values
  ('e2200000-0000-4000-8000-000000000004', 'a2200000-0000-4000-8000-000000000004', 'c2200000-0000-4000-8000-000000000001', 'CONFIRMADA');
insert into public.contenidos_completados (inscripcion_id, contenido_id) values ('e2200000-0000-4000-8000-000000000004', 922002);
select privado.actualizar_ranking();
select pruebas.como('a2200000-0000-4000-8000-000000000004');
select is((select posicion from public.ranking() where propio), 2, 'Con los mismos puntos se comparte el puesto');
select is((select count(*)::int from public.ranking() where nombre in ('Beto P.', 'Dani L.') and posicion = 2), 2, 'Beto y Dani empatan en el puesto 2');
select pruebas.como_postgres();
select is((select count(distinct semana)::int from public.ranking_semanal), 1, 'Volver a calcular la misma semana reemplaza la foto');

-- Ocultarse rige al instante, sin esperar a la próxima foto.
update public.perfiles set ranking_visible = false where id = 'a2200000-0000-4000-8000-000000000002';
select pruebas.como('a2200000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.ranking() where nombre = 'Beto P.'), 0, 'Quien se oculta desaparece del ranking al instante');
select pruebas.como_postgres();

set local role anon;
select throws_ok($$select * from public.ranking()$$, '42501', null, 'Un visitante no ve el ranking');
reset role;

select * from finish();
rollback;
