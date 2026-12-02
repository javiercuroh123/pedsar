# PEDSAR · Sistema de gestión de cursos y capacitaciones

Sistema web para **PEDSAR E.I.R.L.**: catálogo público, inscripción y pago en línea,
portales de estudiante e instructor, panel de administración y certificados digitales
con código de verificación pública.

## Stack (Tabla 7 del proyecto)

| Área | Tecnología |
|---|---|
| Lenguaje | TypeScript |
| Framework | Next.js 16 (App Router) + React 19 |
| Estilos / UI | TailwindCSS 4 + shadcn/ui |
| Base de datos y servicios | Supabase: PostgreSQL, Auth (roles), Storage |
| Pagos | Yape y Plin (validación administrativa y comprobante en PDF) |
| Correos | Resend |
| Analítica | Google Analytics 4 (+ Meta Pixel) |
| Hosting / monitoreo | Vercel + Sentry |

## Requisitos

- Node.js 20.9+ (probado con 24)
- Docker Desktop (para Supabase local) — o un proyecto en supabase.com

## Puesta en marcha

```bash
npm install
cp .env.example .env.local
npm run db:start          # levanta Supabase local y muestra las claves
```

Copia `Publishable key` y `Secret key` que imprime `db:start` a `.env.local`, luego:

```bash
npm run db:reset          # aplica migraciones + datos de ejemplo
npm run db:types          # genera src/types/database.ts tipado
npm run dev               # http://localhost:3000
```

- Studio (BD visual): http://127.0.0.1:54323
- Correos locales (verificación, recuperación): http://127.0.0.1:54324
- Para convertir una cuenta en administrador:
  `update perfiles set rol = 'administrador' where correo = 'tu@correo.com';`

## Estructura

```
supabase/
  migrations/…_esquema_inicial.sql   Diagrama de clases → tablas, enums, triggers, RLS y buckets
  seed.sql                           Categorías, cursos y cupón de ejemplo
src/
  proxy.ts                           Refresca la sesión y protege /admin, /instructor, /estudiante, /cuenta
  app/
    (publico)/                       Inicio, catálogo, detalle, inscripción, verificar, nosotros, contacto
    (auth)/                          Login, registro, recuperar contraseña
    auth/confirm/                    Enlaces de verificación de Supabase Auth
    estudiante/  instructor/  admin/ Portales por rol (cada layout valida el rol)
    cuenta/                          Perfil, notificaciones, nueva contraseña (todos los roles)
    api/salud/                       Health check para monitoreo
  features/                          Lógica por paquete del diagrama de clases
    usuarios/  catalogo/  matricula/  certificacion/
  lib/
    supabase/  (client, server, proxy, admin)
    pagos/     Habilitación de cobro por Yape y Plin
    email/     Resend + plantillas
    auth.ts    getUsuarioActual, requireUsuario, requireRol
    auditoria.ts  certificados.ts  formato.ts  env.ts
  config/navegacion.ts               Menús por rol y rutas protegidas
  components/ui/                     shadcn/ui
```

## Seguridad

- **RLS activo en todas las tablas**: cada rol solo ve lo suyo; el admin ve todo.
- Un usuario no puede cambiarse el rol ni el estado (trigger `proteger_campos_perfil`).
- El cupo se valida en la base de datos (trigger), no solo en la interfaz.
- Las respuestas correctas de las evaluaciones no son legibles por estudiantes.
- `SUPABASE_SECRET_KEY` ignora RLS: úsala solo en `lib/supabase/admin.ts` (servidor).
- Las funciones auxiliares de RLS (`rol_actual`, `es_instructor_de`, …) viven en el esquema
  `privado`, que la API no expone. Solo son públicas a propósito `cupo_disponible`,
  `verificar_certificado` e `instructores_publicos`.

## Estado

Todas las pantallas del prototipo están implementadas y conectadas a Supabase:

- **Sitio público:** inicio (con cursos destacados, más populares y testimonios), catálogo de
  33 cursos virtuales con filtros instantáneos, detalle de curso con temario público, inscripción
  en 3 pasos con cupones, verificación de certificados, nosotros, contacto y privacidad.
- **Estudiante:** panel personalizado con recomendaciones, mis cursos, aula virtual (video con
  conteo de visualización y notas por minuto, PDF con modo sin conexión y enlaces), foros y
  comentarios por lección, evaluaciones con temporizador y calificación en el servidor, logros y
  ranking semanal, encuestas de satisfacción, pagos/reembolsos, certificados en PDF con QR y
  compartir en redes, y mensajes con el instructor.
- **Instructor:** panel, contenidos por módulos (subida validada hasta 50 MB a Storage), plantillas,
  sesiones en vivo y asíncronas, asistencia con faltas justificadas, constructor de evaluaciones y
  banco de preguntas importable desde Excel, notas con reporte del curso en Excel y PDF (HU-40) y
  bandeja unificada de mensajes.
- **Administrador:** dashboard (con ocupación y cursos mejor evaluados), cursos (publicación
  programada, duplicación y plantillas), categorías y subcategorías, inscripciones y pagos,
  reembolsos, cupones, certificados (emisión automática/manual y exportación masiva en ZIP y Excel),
  encuestas, usuarios y roles (incluidos roles temporales), reportes en Excel y PDF (RF-10),
  moderación de reseñas y auditoría exportable en CSV.
- **Cuenta y PWA:** verificación de correo por código de 6 dígitos, login con Google, perfil con
  foto, contraseña, exportación de datos personales (JSON por descarga o correo), notificaciones
  in-app/correo/push (VAPID) y aplicación web progresiva instalable.
- Modo claro/oscuro, alto contraste y tamaño de fuente ajustable (RNF-08).

**Pagos por Yape y Plin (HU-12, RF-09):** al inscribirse se crea la inscripción PENDIENTE, que
reserva el cupo 48 horas (`PLAZO_PAGO_HORAS`). El estudiante realiza la transferencia al celular
configurado en `src/config/empresa.ts`, registra el N.º de operación y la captura opcional (bucket
privado `vouchers`), y el administrador confirma, observa o rechaza en «Inscripciones y pagos». Un
cupón del 100 % confirma la matrícula sin cobro. Se habilita con `PAGO_MANUAL_HABILITADO=true`,
`NEXT_PUBLIC_PAGO_DIRECTO_CELULAR` y `NEXT_PUBLIC_PAGO_DIRECTO_TITULAR`.

**Vencimiento:** si no se paga a tiempo, la inscripción deja de contar en el cupo y una tarea de
pg_cron (cada 15 min) la cancela, marca el pago como VENCIDO y avisa al estudiante. Una inscripción
cancelada no impide volver a inscribirse.

**Comprobante de pago (HU-30):** al aprobarse un pago, un trigger de la BD emite el comprobante
interno `CP01-000001`:

- Congela el cliente (o el RUC y la razón social si pidió factura), el curso, los importes con el
  cupón, el método (Yape o Plin) y el N.º de operación.
- El PDF se genera al vuelo en `/comprobantes/[id]/pdf` y lo enlazan «Pagos» y el correo de
  confirmación.
- Lleva la nota de que **no reemplaza la boleta o factura electrónica SUNAT**, que se emite aparte.

**Certificados (HU-11):** se emiten a quien rinde todas las evaluaciones con nota final ≥ 13/20 y
asiste al 75 % de las sesiones dictadas (`src/config/academico.ts`; la función
`resultado_academico` de la BD calcula nota, asistencia y avance). Quien no cumple solo se emite
como excepción, con un motivo que queda en la auditoría. Al emitir se congelan nombre, curso,
horas, instructor y nota. El PDF (A4, con QR a `/verificar`) se genera al vuelo en
`/certificados/[codigo]/pdf` con pdf-lib y uqr; la verificación pública muestra la nota solo en
los certificados de aprobación.

**Reportes (RF-10, HU-40):** el administrador exporta usuarios, inscripciones e ingresos por
curso, método de pago y mes; el instructor, el reporte de su curso (estudiantes con contacto,
calificaciones y asistencia por sesión), ambos en Excel (`write-excel-file`, `src/lib/excel.ts`)
y PDF (`pdf-lib`, `src/lib/pdf/reporte.ts`).

**Correos y recordatorios (HU-21, HU-39):** al inscribirse (cómo pagar y plazo), al observar, confirmar (con el comprobante) o
rechazar un pago, al publicar una nueva evaluación y al emitir un certificado, además de recordatorios
automáticos por `pg_cron` 1 h antes de cada sesión virtual en vivo y 24 h antes del cierre de evaluaciones.
Se envían con Resend después de responder (`after`), sin demorar la acción; sin `RESEND_API_KEY` solo se
muestran en la consola del servidor. Para producción hay que verificar el dominio de `EMAIL_FROM` en Resend.

**Mensajería (HU-19):** conversación privada entre el estudiante y el instructor, una por curso.
El estudiante escribe desde «Mensajes» o con «Escribir al instructor» en el aula, solo en cursos
con la matrícula confirmada; el instructor responde desde su bandeja, filtrada por curso. La
conversación se actualiza cada 10 segundos mientras está abierta (no es tiempo real) y marca como
leídos los mensajes recibidos. Cada mensaje genera un aviso en la campana; el correo se envía solo
con el primer mensaje sin leer, para no llenar la bandeja. La RLS deja leer y escribir solo a los
dos participantes: el administrador no lee los chats (`supabase/migrations/…_comunidad.sql`,
`src/features/comunidad/mensajes.ts`).

**Reseñas (HU-24):** quien completa el curso (100 % de avance o certificado emitido) lo califica
de 1 a 5 estrellas con una reseña opcional de hasta 500 caracteres, y puede editarla. La BD
verifica la elegibilidad y toma el curso y el autor de la inscripción. El detalle del curso
muestra el promedio y las últimas reseñas con el nombre abreviado («Ana Q.»); el catálogo, el
promedio y la cantidad. El administrador oculta o muestra reseñas en «Reseñas»: las ocultas no se
publican ni cuentan en el promedio, y su autor las sigue viendo con la marca «Oculta por
moderación».

Mejora futura prevista fuera del alcance actual (sección 4.2.3 y Cap. VIII): emisión automática de
boletas y facturas electrónicas XML/PDF ante la SUNAT y pasarela con tarjetas.
Varias funciones (pagos, evaluaciones, notificaciones, auditoría) requieren `SUPABASE_SECRET_KEY`.

## Pruebas (Definición de Terminado)

Las correcciones de integridad y seguridad del 10/11/2026 requieren desplegar el código
junto con su migración. Consulta [cambios, comprobaciones y pasos de aplicación](docs/correcciones-criticas-2026-11-10.md).

```bash
npm test                  # pruebas unitarias (Vitest)
npm run test:cobertura    # con informe de cobertura en coverage/ (mínimo exigido: 70 %)
npm run test:db           # pruebas de la BD con pgTAP (requiere `npm run db:start`)
node scripts/probar-concurrencia.mjs # último cupo/cupón con dos conexiones a Supabase local
```

- **Unitarias** (`tests/unidad`): reglas de aprobación y plazos, acciones de servidor
  (inscripción, pago manual, validación de pagos, emisión de certificados, evaluaciones,
  asistencia…), consultas, rutas (webhook, PDF, exportaciones), PDF y Excel generados
  (se abren y se leen sus textos y celdas) y correos. Supabase se simula con
  `tests/apoyo/supabase-falso.ts`, que registra cada consulta para comprobar qué se leyó o
  escribió. La cobertura se mide sobre la lógica (`src/lib`, `src/config`, `src/features/**/*.ts`,
  rutas y proxy); el umbral de 70 % está en `vitest.config.mts` y hace fallar la ejecución.
- **Base de datos** (`supabase/tests`): RLS por rol (visitante, estudiante, instructor,
  administrador), cupo y reservas de 48 h, vencimiento por pg_cron, reinscripción, N.º de
  operación único, `resultado_academico`, verificación pública de certificados, numeración de
  comprobantes, privacidad de los mensajes y elegibilidad y moderación de las reseñas. Cada archivo
  corre en una transacción que se revierte.
- **CI** (`.github/workflows/calidad.yml`): en cada push y pull request ejecuta lint, tipos,
  pruebas con cobertura, `next build` y las pruebas de la BD contra un Supabase local.

## Despliegue (Vercel)

El repositorio está enlazado a Vercel: cada push a una rama crea un despliegue de
**staging** (preview) y `main` es **producción**. Las funciones corren en `iad1`, la misma
zona que la BD de Supabase (us-east-1).

1. Variables en Vercel → Project → Settings → Environment Variables (ver `.env.example`):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
   (marcarla como *Sensitive*), `RESEND_API_KEY`, `EMAIL_FROM` y `NEXT_PUBLIC_SENTRY_DSN`.
   `NEXT_PUBLIC_SITE_URL` solo hace falta con un dominio propio: si no está, se usa el dominio
   de producción o el de la rama.
2. Supabase → Authentication → URL Configuration: Site URL = dominio de producción y, en
   Redirect URLs, `https://<dominio>/**` y el patrón de los previews de Vercel.
3. Verificación: `GET /api/salud` responde `{"estado":"ok"}` si la app llega a la BD.

## Scripts

| Script | Uso |
|---|---|
| `dev` / `build` / `start` | Desarrollo / compilación / producción |
| `lint` / `typecheck` | Calidad de código |
| `test` / `test:cobertura` | Pruebas unitarias / con cobertura |
| `test:db` | Pruebas de la base de datos (pgTAP, Supabase local) |
| `db:start` / `db:stop` | Supabase local |
| `db:reset` | Recrear la BD con migraciones + seed |
| `db:migration <nombre>` | Nueva migración |
| `db:types` | Regenerar tipos de la BD local |
| `db:types:nube` | Regenerar tipos desde el proyecto vinculado en la nube |
| `db:push` | Aplicar migraciones al proyecto en la nube |
