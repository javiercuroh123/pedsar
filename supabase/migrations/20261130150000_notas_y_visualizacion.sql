-- =====================================================================
-- PEDSAR · HU-61 · Marcadores y notas personales en los videos
--         HU-27 · Registro del tiempo de visualización
-- =====================================================================

-- ---------------------------------------------------------------------
-- HU-61 · Notas privadas del estudiante, asociadas al segundo del video.
-- ---------------------------------------------------------------------
create table public.notas_video (
  id             bigint generated always as identity primary key,
  estudiante_id  uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  contenido_id   bigint not null references public.contenidos (id) on delete cascade,
  segundo        int not null check (segundo between 0 and 86399),
  texto          text not null check (char_length(btrim(texto)) between 1 and 500),
  creado_en      timestamptz not null default now()
);
comment on table public.notas_video is 'HU-61 · Notas personales del estudiante en un minuto del video.';
create index notas_video_estudiante_idx on public.notas_video (estudiante_id, contenido_id, segundo);

alter table public.notas_video enable row level security;
create policy cuenta_activa on public.notas_video as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
-- Son privadas: solo las ve y gestiona su autor.
create policy notas_video_propias on public.notas_video for select to authenticated
  using (estudiante_id = auth.uid());
create policy notas_video_crear on public.notas_video for insert to authenticated
  with check (
    estudiante_id = auth.uid()
    and exists (
      select 1 from public.contenidos c join public.modulos m on m.id = c.modulo_id
      where c.id = contenido_id and privado.esta_inscrito_en(m.curso_id)
    )
  );
create policy notas_video_editar on public.notas_video for update to authenticated
  using (estudiante_id = auth.uid()) with check (estudiante_id = auth.uid());
create policy notas_video_borrar on public.notas_video for delete to authenticated
  using (estudiante_id = auth.uid());

-- ---------------------------------------------------------------------
-- HU-27 · Segundos de video reproducidos por inscripción y lección.
-- Solo se escribe con la RPC (acumula como mucho 2 minutos por llamada).
-- ---------------------------------------------------------------------
create table public.visualizaciones (
  inscripcion_id  uuid not null references public.inscripciones (id) on delete cascade,
  contenido_id    bigint not null references public.contenidos (id) on delete cascade,
  segundos        int not null default 0 check (segundos >= 0),
  actualizado_en  timestamptz not null default now(),
  primary key (inscripcion_id, contenido_id)
);
comment on table public.visualizaciones is 'HU-27 · Tiempo de video reproducido (segundos) por inscripción y contenido.';
create index visualizaciones_contenido_idx on public.visualizaciones (contenido_id);

alter table public.visualizaciones enable row level security;
create policy cuenta_activa on public.visualizaciones as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
-- El estudiante ve lo suyo; el instructor del curso y el administrador, para el seguimiento.
create policy visualizaciones_ver on public.visualizaciones for select to authenticated
  using (privado.puede_ver_inscripcion(inscripcion_id));

create or replace function public.registrar_visualizacion(p_contenido bigint, p_segundos int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inscripcion uuid;
  v_segundos int := least(greatest(coalesce(p_segundos, 0), 0), 120);
begin
  if v_segundos = 0 then return; end if;
  select i.id into v_inscripcion
  from public.contenidos c
  join public.modulos m on m.id = c.modulo_id
  join public.inscripciones i on i.curso_id = m.curso_id
  where c.id = p_contenido and i.estudiante_id = auth.uid() and i.estado = 'CONFIRMADA'
  limit 1;
  if v_inscripcion is null then return; end if; -- sin inscripción vigente no se registra nada
  insert into public.visualizaciones (inscripcion_id, contenido_id, segundos)
  values (v_inscripcion, p_contenido, v_segundos)
  on conflict (inscripcion_id, contenido_id)
  do update set segundos = public.visualizaciones.segundos + excluded.segundos, actualizado_en = now();
end;
$$;
revoke all on function public.registrar_visualizacion(bigint, int) from public, anon;
grant execute on function public.registrar_visualizacion(bigint, int) to authenticated;
