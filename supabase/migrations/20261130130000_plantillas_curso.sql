-- =====================================================================
-- PEDSAR · HU-53 · Plantillas de cursos reutilizables
-- ---------------------------------------------------------------------
-- Una plantilla es una foto de la estructura de un curso (módulos y sus
-- contenidos) y de sus datos generales. No depende del curso de origen:
-- si este se borra, la plantilla sigue sirviendo. Los archivos de los
-- contenidos no se copian; se apunta a los mismos, que nunca se borran.
-- La biblioteca la comparten instructores y administradores.
-- =====================================================================

create table public.plantillas_curso (
  id              bigint generated always as identity primary key,
  nombre          text not null check (char_length(btrim(nombre)) between 3 and 120),
  descripcion     text check (descripcion is null or char_length(descripcion) <= 300),
  autor_id        uuid references public.perfiles (id) on delete set null default auth.uid(),
  curso_origen_id uuid references public.cursos (id) on delete set null,
  -- Datos generales del curso: descripcion, nivel, duracion_horas, precio, cupo_maximo,
  -- categoria_id, requisitos_previos e imagen_url.
  datos           jsonb not null default '{}'::jsonb check (jsonb_typeof(datos) = 'object'),
  -- [{ titulo, orden, contenidos: [{ titulo, tipo, url_archivo, orden }] }]
  estructura      jsonb not null default '[]'::jsonb check (jsonb_typeof(estructura) = 'array'),
  creado_en       timestamptz not null default now()
);
comment on table public.plantillas_curso is 'HU-53 · Plantillas de estructura de cursos (módulos y contenidos).';
create index plantillas_curso_creado_idx on public.plantillas_curso (creado_en desc);

alter table public.plantillas_curso enable row level security;
create policy cuenta_activa on public.plantillas_curso as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
create policy plantillas_ver on public.plantillas_curso for select to authenticated
  using ((select privado.rol_actual()) in ('instructor', 'administrador'));
create policy plantillas_crear on public.plantillas_curso for insert to authenticated
  with check ((select privado.rol_actual()) in ('instructor', 'administrador') and autor_id = auth.uid());
create policy plantillas_borrar on public.plantillas_curso for delete to authenticated
  using (autor_id = auth.uid() or public.es_admin());
