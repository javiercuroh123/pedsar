-- =====================================================================
-- PEDSAR · HU-57 · Banco de preguntas reutilizable
-- ---------------------------------------------------------------------
-- Cada instructor mantiene su banco de preguntas de opción múltiple,
-- agrupadas por categoría, para reutilizarlas al crear evaluaciones. Al
-- usarlas se copian a la evaluación (public.preguntas): editar o borrar
-- una pregunta del banco no cambia las evaluaciones ya publicadas.
-- =====================================================================

create table public.banco_preguntas (
  id              bigint generated always as identity primary key,
  autor_id        uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  categoria       text not null check (char_length(btrim(categoria)) between 1 and 80),
  enunciado       text not null check (char_length(btrim(enunciado)) between 3 and 1000),
  -- Lista de 2 a 6 opciones de texto; «correcta» es la posición (desde 0) de la buena.
  opciones        jsonb not null check (jsonb_typeof(opciones) = 'array' and jsonb_array_length(opciones) between 2 and 6),
  correcta        int not null check (correcta >= 0),
  puntaje         numeric(6, 2) not null default 4 check (puntaje > 0 and puntaje <= 100),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  check (correcta < jsonb_array_length(opciones))
);
comment on table public.banco_preguntas is 'HU-57 · Banco de preguntas de opción múltiple de cada instructor.';
create index banco_preguntas_autor_idx on public.banco_preguntas (autor_id, categoria);

create or replace function privado.banco_preguntas_actualizado()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;
create trigger banco_preguntas_actualizado before update on public.banco_preguntas
  for each row execute function privado.banco_preguntas_actualizado();
revoke all on function privado.banco_preguntas_actualizado() from public, anon, authenticated;

alter table public.banco_preguntas enable row level security;
create policy cuenta_activa on public.banco_preguntas as restrictive for all to authenticated
  using ((select privado.usuario_activo())) with check ((select privado.usuario_activo()));
-- El instructor gestiona sus preguntas; el administrador ve y gestiona todas.
create policy banco_ver on public.banco_preguntas for select to authenticated
  using (autor_id = auth.uid() or public.es_admin());
create policy banco_crear on public.banco_preguntas for insert to authenticated
  with check ((select privado.rol_actual()) in ('instructor', 'administrador') and autor_id = auth.uid());
create policy banco_editar on public.banco_preguntas for update to authenticated
  using (autor_id = auth.uid() or public.es_admin())
  with check (autor_id = auth.uid() or public.es_admin());
create policy banco_borrar on public.banco_preguntas for delete to authenticated
  using (autor_id = auth.uid() or public.es_admin());
