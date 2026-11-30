-- =====================================================================
-- PEDSAR · HU-35 · Gamificación con puntos e insignias
--         HU-36 · Ranking de estudiantes (global y por curso, semanal)
-- ---------------------------------------------------------------------
-- Los puntos no se guardan: se calculan de lo que el estudiante ya hizo, así
-- también cuentan los logros anteriores a esta migración:
--   10 por lección completada · 20 por evaluación aprobada (mejor nota ≥ 13/20)
--   5 por evaluación rendida sin aprobar · 5 por asistencia (presente o tardanza)
--   100 por curso culminado (certificado emitido)
-- Las insignias sí se guardan, con su fecha, y se avisan con una notificación.
-- El ranking es una foto semanal (pg_cron, lunes 00:00 de Lima) que solo
-- incluye a quien no se ocultó y muestra el nombre abreviado («Ana Q.»).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Puntos por inscripción confirmada
-- ---------------------------------------------------------------------
create or replace function privado.puntos_por_inscripcion(p_estudiante uuid default null)
returns table (
  inscripcion_id uuid, estudiante_id uuid, curso_id uuid,
  lecciones int, evaluaciones_aprobadas int, evaluaciones_rendidas int, asistencias int, certificado boolean, puntos int
)
language sql stable security definer set search_path = '' as $$
  select d.*,
         d.lecciones * 10 + d.evaluaciones_aprobadas * 20 + (d.evaluaciones_rendidas - d.evaluaciones_aprobadas) * 5
           + d.asistencias * 5 + case when d.certificado then 100 else 0 end
  from (
    select i.id, i.estudiante_id, i.curso_id,
           (select count(*) from public.contenidos_completados cc where cc.inscripcion_id = i.id)::int,
           coalesce(ev.aprobadas, 0)::int,
           coalesce(ev.rendidas, 0)::int,
           (select count(*) from public.asistencias a where a.inscripcion_id = i.id and a.estado::text in ('PRESENTE', 'TARDANZA'))::int,
           exists (select 1 from public.certificados c where c.inscripcion_id = i.id)
    from public.inscripciones i
    left join lateral (
      select count(*) filter (where x.mejor >= 0.65) as aprobadas, count(*) as rendidas
      from (
        select max(t.puntaje_obtenido / nullif(e.puntaje_total, 0)) as mejor
        from public.intentos_evaluacion t
        join public.evaluaciones e on e.id = t.evaluacion_id
        where t.inscripcion_id = i.id and t.puntaje_obtenido is not null
        group by t.evaluacion_id
      ) x
    ) ev on true
    where i.estado = 'CONFIRMADA' and (p_estudiante is null or i.estudiante_id = p_estudiante)
  ) d (inscripcion_id, estudiante_id, curso_id, lecciones, evaluaciones_aprobadas, evaluaciones_rendidas, asistencias, certificado)
$$;
revoke all on function privado.puntos_por_inscripcion(uuid) from public, anon, authenticated;

-- Detalle propio por curso (para la página de logros).
create or replace function public.mis_puntos()
returns table (
  curso_id uuid, curso text, lecciones int, evaluaciones_aprobadas int, evaluaciones_rendidas int, asistencias int, certificado boolean, puntos int
)
language sql stable security definer set search_path = '' as $$
  select p.curso_id, c.titulo, p.lecciones, p.evaluaciones_aprobadas, p.evaluaciones_rendidas, p.asistencias, p.certificado, p.puntos
  from privado.puntos_por_inscripcion(auth.uid()) p
  join public.cursos c on c.id = p.curso_id
  where auth.uid() is not null
  order by p.puntos desc, c.titulo
$$;
revoke all on function public.mis_puntos() from public, anon;
grant execute on function public.mis_puntos() to authenticated;

-- ---------------------------------------------------------------------
-- HU-35 · Insignias
-- ---------------------------------------------------------------------
create table public.insignias_obtenidas (
  estudiante_id uuid not null references public.perfiles (id) on delete cascade,
  codigo        text not null check (codigo in ('PRIMERA_LECCION', 'EVALUACION_PERFECTA', 'PRIMER_CURSO', 'ASISTENCIA_PERFECTA', 'CINCO_CURSOS')),
  obtenida_en   timestamptz not null default now(),
  primary key (estudiante_id, codigo)
);
comment on table public.insignias_obtenidas is 'HU-35 · Insignias ganadas por cada estudiante.';

alter table public.insignias_obtenidas enable row level security;
create policy cuenta_activa on public.insignias_obtenidas as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
-- Solo lectura: las otorga la BD.
create policy insignias_ver on public.insignias_obtenidas for select to authenticated
  using (estudiante_id = auth.uid() or public.es_admin());

create or replace function privado.otorgar_insignias(p_estudiante uuid, p_notificar boolean default true)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_certificados int;
  v_nuevas int := 0;
  r record;
begin
  if p_estudiante is null then return 0; end if;
  select count(*) into v_certificados
  from public.certificados c join public.inscripciones i on i.id = c.inscripcion_id
  where i.estudiante_id = p_estudiante;

  for r in
    select * from (values
      ('PRIMERA_LECCION', 'Primera lección',
        exists (select 1 from public.contenidos_completados cc join public.inscripciones i on i.id = cc.inscripcion_id where i.estudiante_id = p_estudiante)),
      ('EVALUACION_PERFECTA', 'Evaluación perfecta',
        exists (select 1 from public.intentos_evaluacion t join public.inscripciones i on i.id = t.inscripcion_id
                join public.evaluaciones e on e.id = t.evaluacion_id
                where i.estudiante_id = p_estudiante and e.puntaje_total > 0 and t.puntaje_obtenido >= e.puntaje_total)),
      ('PRIMER_CURSO', 'Primer curso culminado', v_certificados >= 1),
      ('ASISTENCIA_PERFECTA', 'Asistencia perfecta',
        exists (select 1 from public.certificados c join public.inscripciones i on i.id = c.inscripcion_id
                where i.estudiante_id = p_estudiante and c.asistencia >= 100)),
      ('CINCO_CURSOS', 'Cinco cursos culminados', v_certificados >= 5)
    ) as reglas (codigo, nombre, cumple)
    where cumple
  loop
    insert into public.insignias_obtenidas (estudiante_id, codigo) values (p_estudiante, r.codigo)
    on conflict do nothing;
    if found then
      v_nuevas := v_nuevas + 1;
      if p_notificar then
        insert into public.notificaciones (usuario_id, mensaje, enlace)
        values (p_estudiante, format('¡Ganaste la insignia «%s»! Mira tus logros y tu puesto en el ranking.', r.nombre), '/estudiante/logros');
      end if;
    end if;
  end loop;
  return v_nuevas;
end;
$$;
revoke all on function privado.otorgar_insignias(uuid, boolean) from public, anon, authenticated;

-- Se revisan al completar una lección, rendir una evaluación o recibir un certificado.
create or replace function privado.revisar_insignias()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.otorgar_insignias((select estudiante_id from public.inscripciones where id = new.inscripcion_id));
  return new;
end;
$$;
revoke all on function privado.revisar_insignias() from public, anon, authenticated;

create trigger insignias_por_leccion after insert on public.contenidos_completados
  for each row execute function privado.revisar_insignias();
create trigger insignias_por_evaluacion after insert or update of puntaje_obtenido on public.intentos_evaluacion
  for each row when (new.puntaje_obtenido is not null) execute function privado.revisar_insignias();
create trigger insignias_por_certificado after insert on public.certificados
  for each row execute function privado.revisar_insignias();

-- ---------------------------------------------------------------------
-- HU-36 · Ranking semanal
-- ---------------------------------------------------------------------
alter table public.perfiles add column ranking_visible boolean not null default true;
comment on column public.perfiles.ranking_visible is 'HU-36 · Si el estudiante aparece (con su nombre abreviado) en el ranking.';

create table public.ranking_semanal (
  semana         date not null,
  curso_id       uuid references public.cursos (id) on delete cascade, -- null = ranking global
  estudiante_id  uuid not null references public.perfiles (id) on delete cascade,
  puntos         int not null,
  posicion       int not null
);
comment on table public.ranking_semanal is 'HU-36 · Foto semanal del ranking (global con curso_id null, o por curso). Se lee con public.ranking().';
create unique index ranking_semanal_unico on public.ranking_semanal (semana, coalesce(curso_id, '00000000-0000-0000-0000-000000000000'::uuid), estudiante_id);
create index ranking_semanal_consulta on public.ranking_semanal (semana, curso_id, posicion);
-- Sin políticas ni permisos: solo se lee con public.ranking(), que abrevia los nombres.
alter table public.ranking_semanal enable row level security;
revoke all on public.ranking_semanal from anon, authenticated;

create or replace function privado.actualizar_ranking()
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_semana date := date_trunc('week', now() at time zone 'America/Lima')::date;
  v_filas int;
begin
  delete from public.ranking_semanal where semana = v_semana;
  with p as (
    select pp.* from privado.puntos_por_inscripcion() pp
    join public.perfiles pf on pf.id = pp.estudiante_id
    where pf.estado and pf.ranking_visible and pf.rol = 'estudiante'
  ),
  global as (
    select estudiante_id, sum(puntos)::int as puntos from p group by estudiante_id having sum(puntos) > 0
  )
  insert into public.ranking_semanal (semana, curso_id, estudiante_id, puntos, posicion)
  select v_semana, null, estudiante_id, puntos, rank() over (order by puntos desc) from global
  union all
  select v_semana, curso_id, estudiante_id, puntos, rank() over (partition by curso_id order by puntos desc) from p where puntos > 0;
  get diagnostics v_filas = row_count;
  -- Se conservan las últimas 8 semanas.
  delete from public.ranking_semanal where semana < v_semana - 56;
  return v_filas;
end;
$$;
revoke all on function privado.actualizar_ranking() from public, anon, authenticated;

-- Ranking de la última semana: global (p_curso null) o de un curso donde se está
-- inscrito o que se dicta. Devuelve los primeros p_limite y, aparte, la fila propia.
create or replace function public.ranking(p_curso uuid default null, p_limite int default 20)
returns table (semana date, posicion int, nombre text, puntos int, insignias int, propio boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_semana date;
begin
  if auth.uid() is null or not privado.usuario_activo() then
    raise exception 'Inicia sesión para ver el ranking' using errcode = '42501';
  end if;
  if p_curso is not null and not (privado.esta_inscrito_en(p_curso) or privado.es_instructor_de(p_curso) or public.es_admin()) then
    raise exception 'Solo los participantes del curso ven su ranking' using errcode = '42501';
  end if;
  select max(r.semana) into v_semana from public.ranking_semanal r;
  return query
    select r.semana, r.posicion,
           split_part(btrim(pf.nombres), ' ', 1) || coalesce(' ' || nullif(left(btrim(pf.apellidos), 1), '') || '.', ''),
           r.puntos,
           (select count(*)::int from public.insignias_obtenidas io where io.estudiante_id = r.estudiante_id),
           r.estudiante_id = auth.uid()
    from public.ranking_semanal r
    join public.perfiles pf on pf.id = r.estudiante_id
    -- Ocultarse rige al instante; volver a aparecer, desde la próxima foto semanal.
    where r.semana = v_semana and r.curso_id is not distinct from p_curso and pf.ranking_visible
      and (r.posicion <= least(greatest(coalesce(p_limite, 20), 1), 100) or r.estudiante_id = auth.uid())
    order by r.posicion, pf.nombres;
end;
$$;
revoke all on function public.ranking(uuid, int) from public, anon;
grant execute on function public.ranking(uuid, int) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('ranking-semanal') where exists (select 1 from cron.job where jobname = 'ranking-semanal');
    -- Lunes 05:00 UTC = lunes 00:00 en Lima.
    perform cron.schedule('ranking-semanal', '0 5 * * 1', 'select privado.actualizar_ranking()');
  end if;
end $$;

-- Insignias ya ganadas (sin notificar) y primera foto del ranking.
select privado.otorgar_insignias(i.estudiante_id, false)
from (select distinct estudiante_id from public.inscripciones where estado = 'CONFIRMADA') i;
select privado.actualizar_ranking();
