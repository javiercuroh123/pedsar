-- =====================================================================
-- HU-32 · Cupones asignados a cursos específicos.
-- Un cupón sin filas en cupon_cursos vale para todos los cursos (como hasta
-- ahora); con filas, solo para esos cursos. registrar_matricula lo vuelve a
-- verificar dentro de la transacción de la matrícula.
-- =====================================================================

create table public.cupon_cursos (
  cupon_id  bigint not null references public.cupones (id) on delete cascade,
  curso_id  uuid   not null references public.cursos (id) on delete cascade,
  primary key (cupon_id, curso_id)
);
create index cupon_cursos_curso_idx on public.cupon_cursos (curso_id);

alter table public.cupon_cursos enable row level security;
-- Igual que cupones: solo el administrador los gestiona; el servidor valida con service_role.
create policy "cupon_cursos_admin" on public.cupon_cursos for all
  using (public.es_admin()) with check (public.es_admin());

-- Mismo cuerpo que 20261110180000; solo se añade la comprobación del curso del cupón.
create or replace function public.registrar_matricula(p_estudiante uuid, p_curso uuid, p_metodo public.metodo_pago,
  p_cupon text, p_monto numeric, p_facturacion jsonb)
returns table(inscripcion_id uuid, codigo text, vence_en timestamptz, pago_id uuid, monto numeric, cupon_id bigint)
language plpgsql security invoker set search_path = '' as $$
declare c public.cursos; cp public.cupones; i public.inscripciones; p public.pagos; importe numeric; usados int;
begin
  if not exists(select 1 from public.perfiles where id = p_estudiante and estado and rol = 'estudiante') then
    raise exception 'Estudiante no habilitado' using errcode = '42501';
  end if;
  if p_metodo not in ('CULQI', 'YAPE', 'PLIN') then raise exception 'Medio no disponible'; end if;
  select * into c from public.cursos where id = p_curso and estado = 'PUBLICADO' for no key update;
  if not found then raise exception 'Curso no disponible' using errcode = '22023'; end if;
  if not public.cumple_prerrequisito(p_estudiante, p_curso) then
    raise exception 'Debes completar primero el curso prerrequisito antes de inscribirte' using errcode = '22023';
  end if;
  if nullif(trim(p_cupon), '') is not null then
    select cu.* into cp from public.cupones cu where cu.codigo = upper(trim(p_cupon)) for update;
    if not found or not cp.activo or cp.fecha_vigencia < (now() at time zone 'America/Lima')::date then
      raise exception 'El cupón ya no está disponible. Revisa el importe antes de inscribirte.' using errcode = '22023';
    end if;
    if exists (select 1 from public.cupon_cursos cc where cc.cupon_id = cp.id)
       and not exists (select 1 from public.cupon_cursos cc where cc.cupon_id = cp.id and cc.curso_id = p_curso) then
      raise exception 'El cupón no aplica a este curso. Revisa el importe antes de inscribirte.' using errcode = '22023';
    end if;
    select count(*) into usados from public.pagos pa join public.inscripciones ins on ins.id = pa.inscripcion_id
      where pa.cupon_id = cp.id and (pa.estado = 'APROBADO' or (pa.estado = 'PENDIENTE' and ins.estado = 'PENDIENTE' and (ins.vence_en is null or ins.vence_en > now())));
    if cp.usos_maximos is not null and usados >= cp.usos_maximos then
      raise exception 'El cupón agotó sus usos. Revisa el importe antes de inscribirte.' using errcode = '22023';
    end if;
  end if;
  importe = round(c.precio * (1 - coalesce(cp.porcentaje_descuento, 0) / 100), 2);
  if p_monto is null or importe <> p_monto then
    raise exception 'El precio cambió. Revisa el importe antes de inscribirte.' using errcode = '22023';
  end if;
  insert into public.inscripciones(estudiante_id, curso_id) values(p_estudiante, p_curso) returning * into i;
  insert into public.pagos(inscripcion_id, monto, metodo, cupon_id, datos_facturacion)
    values(i.id, importe, p_metodo, cp.id, p_facturacion) returning * into p;
  return query select i.id, i.codigo, i.vence_en, p.id, importe, cp.id;
end $$;
revoke all on function public.registrar_matricula(uuid,uuid,public.metodo_pago,text,numeric,jsonb) from public, anon, authenticated;
grant execute on function public.registrar_matricula(uuid,uuid,public.metodo_pago,text,numeric,jsonb) to service_role;
