-- =====================================================================
-- PEDSAR · Temario público detallado (HU-06 y HU-08)
-- Los módulos incorporan una descripción y cada contenido decide si su
-- título aparece en la ficha pública. Las URL y rutas de Storage siguen
-- protegidas por RLS: el RPC público nunca las devuelve.
-- =====================================================================

alter table public.modulos
  add column descripcion text,
  add constraint modulos_descripcion_largo
    check (descripcion is null or char_length(descripcion) <= 1000);

alter table public.contenidos
  add column visible_en_temario boolean not null default true;

comment on column public.modulos.descripcion is
  'Resumen u objetivo del módulo visible en la ficha pública del curso.';
comment on column public.contenidos.visible_en_temario is
  'Controla si el título aparece en el temario público; nunca publica la URL o ruta del material.';

-- La función privilegiada solo puede leer cursos PUBLICADO y proyecta campos
-- no sensibles. La envoltura pública sigue el patrón de horarios_publicos.
create function privado.temario_publico(p_curso uuid)
returns table(
  modulo_id bigint,
  modulo_titulo text,
  modulo_descripcion text,
  modulo_orden integer,
  contenido_id bigint,
  contenido_titulo text,
  contenido_orden integer
)
language sql stable security definer set search_path = '' as $$
  select
    m.id,
    m.titulo,
    m.descripcion,
    m.orden,
    c.id,
    c.titulo,
    c.orden
  from public.modulos m
  join public.cursos curso on curso.id = m.curso_id
  left join public.contenidos c
    on c.modulo_id = m.id and c.visible_en_temario
  where curso.id = p_curso and curso.estado = 'PUBLICADO'
  order by m.orden, m.id, c.orden, c.id
$$;

create function public.temario_publico(p_curso uuid)
returns table(
  modulo_id bigint,
  modulo_titulo text,
  modulo_descripcion text,
  modulo_orden integer,
  contenido_id bigint,
  contenido_titulo text,
  contenido_orden integer
)
language sql stable security invoker set search_path = '' as $$
  select * from privado.temario_publico(p_curso)
$$;

revoke all on function privado.temario_publico(uuid), public.temario_publico(uuid) from public;
grant execute on function privado.temario_publico(uuid), public.temario_publico(uuid)
  to anon, authenticated, service_role;

comment on function public.temario_publico(uuid) is
  'HU-06 · Devuelve solo títulos, descripciones y orden del temario de un curso PUBLICADO; no expone URL ni rutas privadas.';
