-- =====================================================================
-- HU-50 · Validación de archivos en el servidor.
-- Storage rechaza la subida si el archivo supera el límite del bucket o si su
-- tipo MIME no está en la lista, aunque alguien se salte el formulario.
-- Solo afecta a las subidas nuevas: los archivos existentes no se tocan.
-- La lista de «contenidos» es la misma de src/lib/archivos.ts.
-- =====================================================================

-- Materiales de los cursos: documentos, imágenes, comprimidos y videos de hasta 50 MB.
update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array[
         'application/pdf',
         'application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.ms-excel',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/vnd.ms-powerpoint',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation',
         'application/zip',
         'application/vnd.rar',
         'image/png', 'image/jpeg', 'image/webp',
         'video/mp4', 'video/webm'
       ]
 where id = 'contenidos';

-- Portadas de cursos (5 MB) y fotos de perfil (2 MB): solo imágenes.
update storage.buckets
   set file_size_limit = 5242880, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
 where id = 'cursos';
update storage.buckets
   set file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
 where id = 'avatares';

-- Firmas de los certificados (HU-11, 500 KB en la app) y PDF de certificados.
update storage.buckets
   set file_size_limit = 1048576, allowed_mime_types = array['image/png', 'image/jpeg', 'application/pdf']
 where id = 'certificados';
