-- =====================================================================
-- PEDSAR · HU-62 · Notificaciones push en el navegador (y en la app, HU-39)
-- ---------------------------------------------------------------------
-- Cada navegador que acepta los avisos guarda su suscripción. Toda
-- notificación in-app nueva (las crea la app o la BD: recordatorios,
-- encuestas, roles temporales…) se envía también como push, según los tipos
-- que cada usuario eligió. pg_cron revisa cada minuto si hay avisos
-- pendientes y, solo entonces, llama a /api/cron/push con pg_net.
--
-- La URL sale de Vault: 'push_url' si existe; si no, se deduce de
-- 'recordatorios_url' (mismo dominio) y se usa la misma 'cron_secret'.
-- Sin esos secretos no se llama a nada (los avisos in-app siguen igual).
-- =====================================================================

create table public.push_suscripciones (
  id          bigint generated always as identity primary key,
  usuario_id  uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) between 20 and 200),
  auth        text not null check (char_length(auth) between 8 and 100),
  agente      text check (agente is null or char_length(agente) <= 300),
  creado_en   timestamptz not null default now(),
  ultimo_envio timestamptz
);
comment on table public.push_suscripciones is 'HU-62 · Suscripciones Web Push de cada navegador o dispositivo.';
create index push_suscripciones_usuario_idx on public.push_suscripciones (usuario_id);

alter table public.push_suscripciones enable row level security;
create policy cuenta_activa on public.push_suscripciones as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
create policy push_propias on public.push_suscripciones for select to authenticated using (usuario_id = auth.uid());
create policy push_borrar on public.push_suscripciones for delete to authenticated using (usuario_id = auth.uid());
-- El alta pasa por registrar_suscripcion_push(): un mismo navegador puede cambiar de cuenta.

create or replace function public.registrar_suscripcion_push(p_endpoint text, p_p256dh text, p_auth text, p_agente text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_activo() then
    raise exception 'Inicia sesión para activar las notificaciones' using errcode = '42501';
  end if;
  -- El navegador pasa a la cuenta actual: la anterior deja de recibir sus avisos aquí.
  delete from public.push_suscripciones where endpoint = p_endpoint;
  insert into public.push_suscripciones (usuario_id, endpoint, p256dh, auth, agente)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_agente, 300));
end;
$$;
revoke all on function public.registrar_suscripcion_push(text, text, text, text) from public, anon;
grant execute on function public.registrar_suscripcion_push(text, text, text, text) to authenticated;

-- Tipos de aviso que el usuario quiere recibir por push (los de HU-49).
alter table public.perfiles
  add column push_categorias text[] not null default array['mensajes', 'clases', 'evaluaciones', 'pagos', 'certificados', 'otros']
  check (push_categorias <@ array['mensajes', 'clases', 'evaluaciones', 'pagos', 'certificados', 'otros']);

-- Marca de envío push de cada notificación (null = pendiente).
alter table public.notificaciones add column push_procesada_en timestamptz;
create index notificaciones_push_pendientes_idx on public.notificaciones (fecha_envio) where push_procesada_en is null;
-- Las que ya existían no se envían.
update public.notificaciones set push_procesada_en = fecha_envio where push_procesada_en is null;

-- Llama a /api/cron/push solo si hay avisos recientes pendientes para alguien suscrito.
create or replace function privado.disparar_push()
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_url     text;
  v_secreto text;
begin
  if not exists (
    select 1 from public.notificaciones n
    where n.push_procesada_en is null and n.fecha_envio > now() - interval '1 hour'
      and exists (select 1 from public.push_suscripciones s where s.usuario_id = n.usuario_id)
  ) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_url';
  if coalesce(v_url, '') = '' then
    select regexp_replace(decrypted_secret, '/api/cron/recordatorios/?$', '/api/cron/push')
      into v_url from vault.decrypted_secrets where name = 'recordatorios_url';
  end if;
  select decrypted_secret into v_secreto from vault.decrypted_secrets where name = 'cron_secret';
  if coalesce(v_url, '') = '' or v_url !~ '/api/cron/push$' or coalesce(v_secreto, '') = '' then
    return null;
  end if;
  return net.http_get(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secreto),
    timeout_milliseconds := 30000
  );
end $$;
revoke all on function privado.disparar_push() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('notificaciones-push')
    where exists (select 1 from cron.job where jobname = 'notificaciones-push');
    perform cron.schedule('notificaciones-push', '* * * * *', 'select privado.disparar_push()');
  end if;
end $$;
