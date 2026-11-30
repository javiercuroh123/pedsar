-- =====================================================================
-- PEDSAR · HU-62 · Notificaciones push
-- Suscripciones por navegador (un navegador pasa a la cuenta que lo activa),
-- privadas para cada usuario; tipos de aviso válidos; marca de envío y
-- disparo del cron solo cuando hay pendientes y Vault está configurado.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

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
  ('a2100000-0000-4000-8000-000000000001', 'ana21@pedsar.test',  '{"nombres":"Ana","apellidos":"Quispe"}'),
  ('a2100000-0000-4000-8000-000000000002', 'beto21@pedsar.test', '{"nombres":"Beto","apellidos":"Paz"}');

select pruebas.como('a2100000-0000-4000-8000-000000000001');
select lives_ok($$select public.registrar_suscripcion_push('https://push.test/navegador-1', repeat('p', 40), repeat('a', 16), 'Chrome')$$,
  'Ana activa las notificaciones en su navegador');
select throws_ok($$select public.registrar_suscripcion_push('http://inseguro.test/x', repeat('p', 40), repeat('a', 16), 'Chrome')$$,
  '23514', null, 'Solo se aceptan endpoints https');
select throws_ok($$insert into public.push_suscripciones (endpoint, p256dh, auth) values ('https://push.test/directo', repeat('p', 40), repeat('a', 16))$$,
  '42501', null, 'No se inserta directamente: pasa por la función');
select is((select count(*)::int from public.push_suscripciones), 1, 'Ana ve su suscripción');

-- El mismo navegador pasa a la cuenta de Beto.
select pruebas.como('a2100000-0000-4000-8000-000000000002');
select public.registrar_suscripcion_push('https://push.test/navegador-1', repeat('q', 40), repeat('b', 16), 'Chrome');
select is((select usuario_id from public.push_suscripciones where endpoint = 'https://push.test/navegador-1'), 'a2100000-0000-4000-8000-000000000002'::uuid,
  'El navegador queda solo en la cuenta que lo activó');
select pruebas.como('a2100000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.push_suscripciones), 0, 'Ana ya no ve esa suscripción');

-- Preferencias de tipos.
select lives_ok($$update public.perfiles set push_categorias = array['mensajes', 'evaluaciones'] where id = auth.uid()$$, 'Ana elige qué tipos recibir');
select throws_ok($$update public.perfiles set push_categorias = array['spam'] where id = auth.uid()$$, '23514', null, 'Solo tipos conocidos');

-- Anónimo no puede suscribirse.
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$select public.registrar_suscripcion_push('https://push.test/anon', repeat('p', 40), repeat('a', 16), 'x')$$, '42501', null, 'Sin sesión no se suscribe');
reset role;

-- Disparo del cron.
select pruebas.como_postgres();
insert into public.notificaciones (usuario_id, mensaje, enlace) values ('a2100000-0000-4000-8000-000000000002', 'Nueva evaluación disponible', '/estudiante/evaluaciones/1');
select ok((select push_procesada_en is null from public.notificaciones where usuario_id = 'a2100000-0000-4000-8000-000000000002' order by id desc limit 1),
  'Las notificaciones nuevas quedan pendientes de push');
-- Hay pendientes y alguien suscrito; si Vault no tiene URL de push/recordatorios, no se llama a nada.
select ok(
  (select privado.disparar_push()) is null or exists (select 1 from vault.decrypted_secrets where name in ('push_url', 'recordatorios_url')),
  'Sin URL en Vault el disparo no hace nada');

select * from finish();
rollback;
