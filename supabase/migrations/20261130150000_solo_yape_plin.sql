-- =====================================================================
-- PEDSAR · Pagos exclusivamente por Yape y Plin (sin pasarela externa)
-- Restringe registrar_matricula a YAPE y PLIN y congela el N.º de
-- operación en el comprobante interno CP01.
-- =====================================================================

create or replace function public.registrar_matricula(p_estudiante uuid, p_curso uuid, p_metodo public.metodo_pago,
  p_cupon text, p_monto numeric, p_facturacion jsonb)
returns table(inscripcion_id uuid, codigo text, vence_en timestamptz, pago_id uuid, monto numeric, cupon_id bigint)
language plpgsql security invoker set search_path = '' as $$
declare c public.cursos; cp public.cupones; i public.inscripciones; p public.pagos; importe numeric; usados int;
begin
  if not exists(select 1 from public.perfiles where id = p_estudiante and estado and rol = 'estudiante') then
    raise exception 'Estudiante no habilitado' using errcode = '42501';
  end if;
  if p_metodo not in ('YAPE', 'PLIN') then
    raise exception 'Medio no disponible' using errcode = '22023';
  end if;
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

create or replace function privado.insertar_comprobante(p_pago uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.comprobantes (pago_id, tipo, serie, numero, fecha_emision, cliente_nombre, cliente_documento, ruc,
                                   razon_social, concepto, subtotal, descuento, total, metodo, referencia_pasarela)
  select p.id,
         coalesce(nullif(p.datos_facturacion ->> 'tipo', ''), 'BOLETA')::public.tipo_comprobante,
         'CP01',
         lpad(nextval('public.comprobante_numero_seq')::text, 6, '0'),
         coalesce((p.fecha_pago at time zone 'America/Lima')::date, current_date),
         trim(e.nombres || ' ' || e.apellidos),
         e.documento,
         nullif(p.datos_facturacion ->> 'ruc', ''),
         nullif(p.datos_facturacion ->> 'razon_social', ''),
         c.titulo,
         greatest(c.precio, p.monto),
         greatest(c.precio - p.monto, 0),
         p.monto,
         p.metodo,
         coalesce(p.numero_operacion, p.referencia_pasarela)
    from public.pagos p
    join public.inscripciones i on i.id = p.inscripcion_id
    join public.perfiles e on e.id = i.estudiante_id
    join public.cursos c on c.id = i.curso_id
   where p.id = p_pago
     and not exists (select 1 from public.comprobantes x where x.pago_id = p.id)
  on conflict (pago_id) do nothing;
end $$;
revoke execute on function privado.insertar_comprobante(uuid) from public, anon, authenticated;
