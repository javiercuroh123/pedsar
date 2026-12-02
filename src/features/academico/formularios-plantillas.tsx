"use client";

import { CopyPlusIcon, LayoutTemplateIcon } from "lucide-react";
import { CampoForm, claseControl, DialogoFormulario } from "@/components/dialogo-formulario";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { crearCursoDesdePlantilla } from "@/features/administracion/acciones";
import { aplicarPlantilla, guardarPlantilla } from "./plantillas";

/** HU-52 · Guarda el curso elegido como plantilla (botón con texto o solo ícono en tablas). */
export function DialogoGuardarPlantilla({ cursoId, titulo, icono = false }: { cursoId: string; titulo: string; icono?: boolean }) {
  const prefijo = `pl-${cursoId}`;
  return (
    <DialogoFormulario
      disparador={
        icono ? (
          <>
            <LayoutTemplateIcon />
            <span className="sr-only">Guardar «{titulo}» como plantilla</span>
          </>
        ) : (
          <>
            <LayoutTemplateIcon /> Guardar como plantilla
          </>
        )
      }
      varianteDisparador={icono ? "ghost" : "outline"}
      tamanoDisparador={icono ? "icon-sm" : "default"}
      titulo="Guardar como plantilla"
      descripcion="Se guardan los módulos, los contenidos y los datos generales del curso para reutilizarlos en otros cursos. Los cambios posteriores al curso no afectan a la plantilla."
      accion={guardarPlantilla}
      textoEnviar="Guardar plantilla"
    >
      <input type="hidden" name="cursoId" value={cursoId} />
      <CampoForm etiqueta="Nombre de la plantilla" htmlFor={`${prefijo}-nombre`}>
        <Input id={`${prefijo}-nombre`} name="nombre" required minLength={3} maxLength={120} defaultValue={titulo} className="h-10" />
      </CampoForm>
      <CampoForm etiqueta="Descripción (opcional)" htmlFor={`${prefijo}-desc`} ayuda="Para qué sirve o a qué público va dirigida (hasta 300 caracteres)">
        <Textarea id={`${prefijo}-desc`} name="descripcion" rows={2} maxLength={300} />
      </CampoForm>
    </DialogoFormulario>
  );
}

/** HU-53 · Copia una plantilla al curso vacío que el instructor tiene abierto. */
export function DialogoAplicarPlantilla({ cursoId, plantillas }: { cursoId: string; plantillas: { id: number; nombre: string; modulos: number; contenidos: number }[] }) {
  return (
    <DialogoFormulario
      disparador={
        <>
          <LayoutTemplateIcon /> Usar una plantilla
        </>
      }
      varianteDisparador="outline"
      titulo="Usar una plantilla"
      descripcion="Se crearán en este curso los módulos y contenidos de la plantilla. Después puedes editarlos sin afectar a la plantilla."
      accion={aplicarPlantilla}
      textoEnviar="Copiar estructura"
    >
      <input type="hidden" name="cursoId" value={cursoId} />
      <CampoForm etiqueta="Plantilla" htmlFor="pl-elegir">
        <select id="pl-elegir" name="plantillaId" required className={claseControl}>
          {plantillas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre} · {p.modulos} módulos, {p.contenidos} contenidos
            </option>
          ))}
        </select>
      </CampoForm>
    </DialogoFormulario>
  );
}

/** HU-53 · Variante de la biblioteca: el instructor elige a cuál de sus cursos vacíos copiarla. */
export function DialogoUsarPlantillaEnCurso({ plantilla, cursos }: { plantilla: { id: number; nombre: string }; cursos: { id: string; titulo: string }[] }) {
  return (
    <DialogoFormulario
      disparador={
        <>
          <CopyPlusIcon /> Usar en un curso
        </>
      }
      varianteDisparador="outline"
      tamanoDisparador="sm"
      titulo={`Usar «${plantilla.nombre}»`}
      descripcion="Solo aparecen tus cursos que todavía no tienen módulos."
      accion={aplicarPlantilla}
      textoEnviar="Copiar estructura"
      envioDeshabilitado={!cursos.length}
    >
      <input type="hidden" name="plantillaId" value={plantilla.id} />
      {cursos.length ? (
        <CampoForm etiqueta="Curso" htmlFor={`pl-curso-${plantilla.id}`}>
          <select id={`pl-curso-${plantilla.id}`} name="cursoId" required className={claseControl}>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titulo}
              </option>
            ))}
          </select>
        </CampoForm>
      ) : (
        <p className="rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          No tienes cursos vacíos. Pide al administrador que te asigne un curso nuevo o que lo cree desde esta plantilla.
        </p>
      )}
    </DialogoFormulario>
  );
}

/** HU-53 · El administrador crea un curso nuevo (en borrador) a partir de la plantilla. */
export function DialogoCursoDesdePlantilla({ plantilla }: { plantilla: { id: number; nombre: string } }) {
  return (
    <DialogoFormulario
      disparador={
        <>
          <CopyPlusIcon /> Crear curso
        </>
      }
      tamanoDisparador="sm"
      titulo="Crear curso desde la plantilla"
      descripcion={`El curso nace en borrador con los datos, módulos y contenidos de «${plantilla.nombre}». Luego asígnale instructor, fechas y publícalo desde «Cursos».`}
      accion={crearCursoDesdePlantilla}
      textoEnviar="Crear curso"
    >
      <input type="hidden" name="plantillaId" value={plantilla.id} />
      <CampoForm etiqueta="Título del nuevo curso" htmlFor={`pl-titulo-${plantilla.id}`}>
        <Input id={`pl-titulo-${plantilla.id}`} name="titulo" required minLength={5} maxLength={150} className="h-10" />
      </CampoForm>
    </DialogoFormulario>
  );
}
