-- =====================================================================
-- PEDSAR · Temario público sin exposición de materiales privados
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.cursos (id, slug, titulo, precio, cupo_maximo, estado) values
  ('d3000000-0000-4000-8000-000000000001', 'prueba-temario-publico', 'Curso con temario', 150, 30, 'PUBLICADO'),
  ('d3000000-0000-4000-8000-000000000002', 'prueba-temario-borrador', 'Curso en borrador', 150, 30, 'BORRADOR');

insert into public.modulos (id, curso_id, titulo, descripcion, orden) overriding system value values
  (923001, 'd3000000-0000-4000-8000-000000000001', 'Fundamentos', 'Objetivos y conceptos iniciales', 1),
  (923002, 'd3000000-0000-4000-8000-000000000002', 'Módulo privado', 'No debe publicarse', 1);

insert into public.contenidos (id, modulo_id, titulo, tipo, url_archivo, orden, visible_en_temario) overriding system value values
  (923001, 923001, 'Tema visible A', 'PDF', 'ruta/privada-a.pdf', 1, true),
  (923002, 923001, 'Tema visible B', 'VIDEO', 'https://www.youtube.com/watch?v=privado', 2, true),
  (923003, 923001, 'Material interno', 'PDF', 'ruta/interna.pdf', 3, false),
  (923004, 923002, 'Tema de borrador', 'PDF', 'ruta/borrador.pdf', 1, true);

perform set_config('role', 'anon', true);
perform set_config('request.jwt.claims', '{"role":"anon"}', true);

select is(
  (select count(*)::int from public.temario_publico('d3000000-0000-4000-8000-000000000001')),
  2,
  'El temario público incluye los módulos y omite los contenidos no visibles'
);
select results_eq(
  $$select contenido_titulo from public.temario_publico('d3000000-0000-4000-8000-000000000001') order by contenido_orden$$,
  array['Tema visible A', 'Tema visible B'],
  'Solo se publican los títulos seleccionados, en su orden'
);
select is(
  (select distinct modulo_descripcion from public.temario_publico('d3000000-0000-4000-8000-000000000001')),
  'Objetivos y conceptos iniciales',
  'La descripción del módulo aparece en el temario'
);
select is_empty(
  $$select * from public.temario_publico('d3000000-0000-4000-8000-000000000002')$$,
  'Un curso en borrador no expone su temario'
);
select is_empty(
  $$select url_archivo from public.contenidos where modulo_id = 923001$$,
  'El visitante sigue sin poder leer las URL o rutas de los materiales'
);
reset role;

select is(
  (select visible_en_temario from public.contenidos where id = 923001),
  true,
  'Los contenidos nuevos pueden mostrarse en el temario por defecto'
);

select * from finish();
rollback;
