-- =====================================================================
-- PEDSAR · HU-51 · Cambio de rol temporal (estudiante → instructor)
-- Solo el administrador lo asigna; se aplica al llegar «desde», se revierte
-- al llegar «hasta», se puede cancelar y cada cambio se notifica.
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
  ('a1700000-0000-4000-8000-000000000001', 'ana17@pedsar.test',   '{"nombres":"Ana","apellidos":"Quispe"}'),
  ('a1700000-0000-4000-8000-000000000002', 'beto17@pedsar.test',  '{"nombres":"Beto","apellidos":"Paz"}'),
  ('a1700000-0000-4000-8000-000000000003', 'admin17@pedsar.test', '{"nombres":"Admin","apellidos":"PEDSAR"}');
update public.perfiles set rol = 'administrador' where id = 'a1700000-0000-4000-8000-000000000003';

-- Un estudiante no puede asignarse el rol.
select pruebas.como('a1700000-0000-4000-8000-000000000001');
select throws_ok($$select public.programar_rol_temporal('a1700000-0000-4000-8000-000000000001', now(), now() + interval '7 days', 'Auxiliar')$$,
  '42501', null, 'Solo el administrador asigna roles temporales');

-- El administrador lo asigna desde ahora: se aplica al instante.
select pruebas.como('a1700000-0000-4000-8000-000000000003');
select throws_ok($$select public.programar_rol_temporal('a1700000-0000-4000-8000-000000000003', now(), now() + interval '7 days', 'Auxiliar')$$,
  '23514', null, 'Solo se asigna a estudiantes');
select throws_ok($$select public.programar_rol_temporal('a1700000-0000-4000-8000-000000000001', now() - interval '2 days', now() - interval '1 day', 'Auxiliar')$$,
  '23514', null, 'El fin debe ser futuro');
select lives_ok($$select public.programar_rol_temporal('a1700000-0000-4000-8000-000000000001', now(), now() + interval '7 days', 'Auxiliar de Excel')$$,
  'El administrador asigna el rol temporal');
select is((select rol::text from public.perfiles where id = 'a1700000-0000-4000-8000-000000000001'), 'instructor', 'Empezando ahora, el rol cambia al instante');
select is((select estado from public.roles_temporales where usuario_id = 'a1700000-0000-4000-8000-000000000001'), 'ACTIVO', 'El rol temporal queda activo');
select is((select rol_anterior::text from public.roles_temporales where usuario_id = 'a1700000-0000-4000-8000-000000000001'), 'estudiante', 'Guarda el rol anterior');
select throws_ok($$select public.programar_rol_temporal('a1700000-0000-4000-8000-000000000001', now(), now() + interval '9 days', 'Otro')$$,
  '23514', null, 'No se asigna otro mientras ya no es estudiante');

-- La persona ve su rol temporal; otro estudiante no.
select pruebas.como('a1700000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.roles_temporales), 0, 'Otro usuario no ve roles temporales ajenos');
select pruebas.como('a1700000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.roles_temporales), 1, 'La persona ve su propio rol temporal');
select ok((select count(*) > 0 from public.notificaciones where mensaje like 'Ahora tienes el rol de instructor%'), 'Se le notificó el cambio de rol');

-- Al vencer el periodo, pg_cron lo revierte y notifica.
select pruebas.como_postgres();
update public.roles_temporales set desde = now() - interval '8 days', hasta = now() - interval '1 minute'
  where usuario_id = 'a1700000-0000-4000-8000-000000000001';
select privado.aplicar_roles_temporales();
select is((select rol::text from public.perfiles where id = 'a1700000-0000-4000-8000-000000000001'), 'estudiante', 'Al terminar vuelve a ser estudiante');
select is((select estado from public.roles_temporales where usuario_id = 'a1700000-0000-4000-8000-000000000001'), 'FINALIZADO', 'El rol temporal queda finalizado');
select ok(exists (select 1 from public.notificaciones where usuario_id = 'a1700000-0000-4000-8000-000000000001' and mensaje like 'Terminó tu periodo%'),
  'Se le notificó el fin del periodo');

-- Uno programado a futuro no cambia nada hasta su fecha, y se puede cancelar.
select pruebas.como('a1700000-0000-4000-8000-000000000003');
select lives_ok($$select public.programar_rol_temporal('a1700000-0000-4000-8000-000000000002', now() + interval '1 day', now() + interval '5 days', 'Auxiliar de Word')$$,
  'Se programa un rol temporal a futuro');
select is((select rol::text from public.perfiles where id = 'a1700000-0000-4000-8000-000000000002'), 'estudiante', 'Antes de la fecha de inicio no cambia el rol');
select lives_ok(format('select public.cancelar_rol_temporal(%s)',
  (select id from public.roles_temporales where usuario_id = 'a1700000-0000-4000-8000-000000000002')),
  'El administrador cancela el rol programado');

select * from finish();
rollback;
