-- =====================================================================
-- PEDSAR · HU-50 · Límites de archivos en los buckets
--         HU-34 · Certificaciones públicas del instructor
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select is((select file_size_limit from storage.buckets where id = 'contenidos'), 52428800::bigint, 'Los contenidos admiten hasta 50 MB');
select ok((select allowed_mime_types @> array['application/pdf', 'video/mp4', 'application/vnd.rar'] from storage.buckets where id = 'contenidos'),
  'Los contenidos aceptan PDF, MP4 y RAR');
select ok((select not ('application/x-msdownload' = any (allowed_mime_types)) and not ('text/html' = any (allowed_mime_types)) from storage.buckets where id = 'contenidos'),
  'Los contenidos no aceptan ejecutables ni HTML');
select is((select file_size_limit from storage.buckets where id = 'avatares'), 2097152::bigint, 'Las fotos de perfil admiten hasta 2 MB');
select is((select allowed_mime_types from storage.buckets where id = 'cursos'), array['image/png', 'image/jpeg', 'image/webp'], 'Las portadas solo aceptan imágenes');

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1600000-0000-4000-8000-000000000001', 'luis16@pedsar.test', '{"nombres":"Luis","apellidos":"Ramos"}');
update public.perfiles set rol = 'instructor' where id = 'a1600000-0000-4000-8000-000000000001';

select lives_ok($$update public.perfiles set certificaciones = E'Cisco CCNA (2024)\nAzure Fundamentals' where id = 'a1600000-0000-4000-8000-000000000001'$$,
  'El instructor guarda sus certificaciones');
select throws_ok($$update public.perfiles set certificaciones = repeat('x', 601) where id = 'a1600000-0000-4000-8000-000000000001'$$,
  '23514', null, 'No se aceptan más de 600 caracteres');
select is((select certificaciones from public.instructores_publicos(array['a1600000-0000-4000-8000-000000000001'::uuid])),
  E'Cisco CCNA (2024)\nAzure Fundamentals', 'La función pública devuelve las certificaciones');
select ok(has_function_privilege('anon', 'public.instructores_publicos(uuid[])', 'execute'), 'Los visitantes pueden verlas en el detalle del curso');

select * from finish();
rollback;
