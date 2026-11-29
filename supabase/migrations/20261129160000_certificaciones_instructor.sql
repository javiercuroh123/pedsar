-- HU-34 · Certificaciones del instructor
--
-- Lista de certificaciones (una por línea, hasta 600 caracteres) que el
-- instructor edita en su perfil y el administrador puede cargar o corregir.
-- Se publica en el detalle del curso junto con la especialidad y la biografía.

alter table public.perfiles add column if not exists certificaciones text;

alter table public.perfiles drop constraint if exists perfiles_certificaciones_largo;
alter table public.perfiles add constraint perfiles_certificaciones_largo
  check (certificaciones is null or char_length(btrim(certificaciones)) between 1 and 600);

comment on column public.perfiles.certificaciones is 'HU-34 · Certificaciones públicas del instructor, una por línea (hasta 600 caracteres).';

-- La función pública suma las certificaciones; cambiar sus columnas exige recrearla.
drop function if exists public.instructores_publicos(uuid[]);

create function public.instructores_publicos(p_ids uuid[])
returns table (id uuid, nombres text, apellidos text, especialidad text, avatar_url text, biografia text, certificaciones text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nombres, p.apellidos, p.especialidad, p.avatar_url, p.biografia, p.certificaciones
  from public.perfiles p
  where p.rol = 'instructor' and p.estado and p.id = any (p_ids)
$$;

revoke execute on function public.instructores_publicos(uuid[]) from public;
grant execute on function public.instructores_publicos(uuid[]) to anon, authenticated;

comment on function public.instructores_publicos(uuid[]) is
  'Pública a propósito: nombre, especialidad, foto, biografía y certificaciones del instructor en el catálogo (HU-06 · HU-34).';
