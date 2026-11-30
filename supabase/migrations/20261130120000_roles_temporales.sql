-- =====================================================================
-- PEDSAR · HU-51 · Cambio de rol temporal (estudiante → instructor)
-- ---------------------------------------------------------------------
-- El administrador asigna a un estudiante el rol de instructor entre dos
-- fechas (auxiliar docente). Al llegar «desde», pg_cron cambia el rol; al
-- llegar «hasta», lo devuelve al rol anterior. Cada cambio se notifica.
-- Mientras dure, la persona usa el portal del instructor; sus inscripciones
-- se conservan y vuelve a verlas al terminar el periodo.
-- =====================================================================

create table public.roles_temporales (
  id            bigint generated always as identity primary key,
  usuario_id    uuid not null references public.perfiles (id) on delete cascade,
  rol           public.rol_usuario not null default 'instructor' check (rol = 'instructor'),
  rol_anterior  public.rol_usuario,
  desde         timestamptz not null,
  hasta         timestamptz not null,
  motivo        text not null check (char_length(btrim(motivo)) between 3 and 300),
  estado        text not null default 'PROGRAMADO' check (estado in ('PROGRAMADO', 'ACTIVO', 'FINALIZADO', 'CANCELADO')),
  creado_por    uuid references public.perfiles (id) on delete set null,
  creado_en     timestamptz not null default now(),
  aplicado_en   timestamptz,
  revertido_en  timestamptz,
  check (hasta > desde)
);
comment on table public.roles_temporales is 'HU-51 · Roles temporales con reversión automática (pg_cron cada 5 min).';

-- Un solo rol temporal vigente (programado o activo) por persona.
create unique index roles_temporales_vigente_idx on public.roles_temporales (usuario_id)
  where estado in ('PROGRAMADO', 'ACTIVO');
create index roles_temporales_pendientes_idx on public.roles_temporales (estado, desde, hasta)
  where estado in ('PROGRAMADO', 'ACTIVO');

alter table public.roles_temporales enable row level security;
create policy cuenta_activa on public.roles_temporales as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
create policy roles_temporales_ver on public.roles_temporales for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());
-- Las altas y cancelaciones pasan por las funciones de abajo; el admin solo
-- actualiza directamente para cancelar al cambiar el rol a mano.
create policy roles_temporales_admin on public.roles_temporales for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- ---------------------------------------------------------------------
-- Aplica los inicios y fines pendientes. La ejecutan pg_cron y las RPC.
-- ---------------------------------------------------------------------
create or replace function privado.aplicar_roles_temporales()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rt record;
  v_rol public.rol_usuario;
  v_cursos int;
begin
  -- Fines: devuelve el rol anterior si nadie lo cambió a mano entretanto.
  for rt in
    select * from public.roles_temporales
    where estado = 'ACTIVO' and hasta <= now()
    for update skip locked
  loop
    update public.perfiles set rol = rt.rol_anterior
      where id = rt.usuario_id and rol = rt.rol;
    update public.roles_temporales set estado = 'FINALIZADO', revertido_en = now() where id = rt.id;
    insert into public.notificaciones (usuario_id, mensaje, enlace)
    values (rt.usuario_id,
            'Terminó tu periodo como instructor auxiliar. Tu cuenta volvió al rol de estudiante.',
            '/estudiante');
    -- Si aún figura como instructor de algún curso, se avisa para reasignarlo.
    select count(*) into v_cursos from public.cursos where instructor_id = rt.usuario_id;
    if v_cursos > 0 then
      insert into public.notificaciones (usuario_id, mensaje, enlace)
      select p.id,
             format('Terminó el rol temporal de %s %s, pero sigue a cargo de %s curso(s). Reasígnalos a otro instructor.',
                    u.nombres, u.apellidos, v_cursos),
             '/admin/cursos'
      from public.perfiles p, public.perfiles u
      where p.rol = 'administrador' and p.estado and u.id = rt.usuario_id;
    end if;
  end loop;

  -- Programados que vencieron sin llegar a aplicarse (p. ej., cuenta desactivada).
  update public.roles_temporales set estado = 'FINALIZADO'
    where estado = 'PROGRAMADO' and hasta <= now();

  -- Inicios: solo a estudiantes activos.
  for rt in
    select * from public.roles_temporales
    where estado = 'PROGRAMADO' and desde <= now() and hasta > now()
    for update skip locked
  loop
    select rol into v_rol from public.perfiles where id = rt.usuario_id and estado for update;
    if v_rol is distinct from 'estudiante' then
      continue; -- se reintenta en la siguiente pasada; vence solo si nunca aplica
    end if;
    update public.perfiles set rol = rt.rol where id = rt.usuario_id;
    update public.roles_temporales set estado = 'ACTIVO', rol_anterior = v_rol, aplicado_en = now() where id = rt.id;
    insert into public.notificaciones (usuario_id, mensaje, enlace)
    values (rt.usuario_id,
            format('Ahora tienes el rol de instructor auxiliar hasta el %s. Tu portal cambió al del instructor.',
                   to_char(rt.hasta at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI')),
            '/instructor');
  end loop;
end;
$$;
revoke all on function privado.aplicar_roles_temporales() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- RPC del administrador: programar y cancelar.
-- ---------------------------------------------------------------------
create or replace function public.programar_rol_temporal(p_usuario uuid, p_desde timestamptz, p_hasta timestamptz, p_motivo text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v_id bigint;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador asigna roles temporales' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfiles where id = p_usuario and estado and rol = 'estudiante') then
    raise exception 'Solo se asigna a estudiantes activos' using errcode = '23514';
  end if;
  if p_hasta <= greatest(p_desde, now()) then
    raise exception 'La fecha de fin debe ser posterior al inicio y a la fecha actual' using errcode = '23514';
  end if;
  insert into public.roles_temporales (usuario_id, desde, hasta, motivo, creado_por)
  values (p_usuario, p_desde, p_hasta, btrim(p_motivo), auth.uid())
  returning id into v_id;

  if p_desde > now() then
    insert into public.notificaciones (usuario_id, mensaje, enlace)
    values (p_usuario,
            format('Se te asignó el rol de instructor auxiliar del %s al %s.',
                   to_char(p_desde at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'),
                   to_char(p_hasta at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI')),
            '/estudiante');
  end if;
  perform privado.aplicar_roles_temporales(); -- si empieza ya, se aplica al instante
  return v_id;
end;
$$;

create or replace function public.cancelar_rol_temporal(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare rt public.roles_temporales;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador cancela roles temporales' using errcode = '42501';
  end if;
  select * into rt from public.roles_temporales where id = p_id and estado in ('PROGRAMADO', 'ACTIVO') for update;
  if not found then
    raise exception 'El rol temporal ya no está vigente' using errcode = 'P0002';
  end if;
  if rt.estado = 'ACTIVO' then
    update public.perfiles set rol = rt.rol_anterior where id = rt.usuario_id and rol = rt.rol;
    insert into public.notificaciones (usuario_id, mensaje, enlace)
    values (rt.usuario_id, 'Se canceló tu rol de instructor auxiliar. Tu cuenta volvió al rol de estudiante.', '/estudiante');
  else
    insert into public.notificaciones (usuario_id, mensaje, enlace)
    values (rt.usuario_id, 'Se canceló el rol de instructor auxiliar que tenías programado.', '/estudiante');
  end if;
  update public.roles_temporales
    set estado = 'CANCELADO', revertido_en = case when rt.estado = 'ACTIVO' then now() end
    where id = p_id;
end;
$$;

revoke all on function public.programar_rol_temporal(uuid, timestamptz, timestamptz, text), public.cancelar_rol_temporal(bigint) from public, anon;
grant execute on function public.programar_rol_temporal(uuid, timestamptz, timestamptz, text), public.cancelar_rol_temporal(bigint) to authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'roles-temporales') then
    perform cron.unschedule('roles-temporales');
  end if;
  perform cron.schedule('roles-temporales', '*/5 * * * *', 'select privado.aplicar_roles_temporales()');
end;
$$;
