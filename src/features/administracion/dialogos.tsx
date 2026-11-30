"use client";

import { CalendarClockIcon, CopyIcon, PencilIcon, PlusIcon, UserPlusIcon } from "lucide-react";
import { CampoForm, claseControl, DialogoFormulario } from "@/components/dialogo-formulario";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PLAZO_PAGO_HORAS } from "@/config/matricula";
import { crearCupon, duplicarCurso, editarUsuario, guardarCategoria, invitarUsuario, observarPago, programarRolTemporal } from "./acciones";

/** Validar comprobantes · devuelve el pago al estudiante con el motivo, sin cancelar la inscripción. */
export function DialogoObservarPago({ inscripcionId, codigo }: { inscripcionId: string; codigo: string }) {
  return (
    <DialogoFormulario
      disparador="Observar"
      varianteDisparador="outline"
      tamanoDisparador="sm"
      titulo={`Observar pago ${codigo}`}
      descripcion={`El estudiante verá el motivo y tendrá ${PLAZO_PAGO_HORAS} horas para registrar de nuevo el N.º de operación o la captura. La inscripción sigue pendiente.`}
      accion={observarPago}
      textoEnviar="Devolver al estudiante"
    >
      <input type="hidden" name="inscripcionId" value={inscripcionId} />
      <CampoForm etiqueta="¿Qué debe corregir?" htmlFor={`obs-${inscripcionId}`}>
        <Textarea
          id={`obs-${inscripcionId}`}
          name="motivo"
          rows={3}
          required
          minLength={5}
          maxLength={300}
          placeholder="Ej. No encontramos la operación en Yape; verifica el número o adjunta la captura."
        />
      </CampoForm>
    </DialogoFormulario>
  );
}

export function DialogoCategoria({
  categoria,
  categorias = [],
}: {
  categoria?: { id: number; nombre: string; descripcion: string | null; padre_id?: number | null; imagen_url?: string | null };
  categorias?: { id: number; nombre: string }[];
}) {
  const opcionesPadre = categorias.filter((c) => c.id !== categoria?.id);
  return (
    <DialogoFormulario
      disparador={categoria ? <PencilIcon /> : <><PlusIcon /> Nueva categoría</>}
      varianteDisparador={categoria ? "ghost" : "default"}
      tamanoDisparador={categoria ? "icon-sm" : "default"}
      titulo={categoria ? "Editar categoría" : "Nueva categoría"}
      accion={guardarCategoria}
    >
      <input type="hidden" name="id" value={categoria?.id ?? ""} />
      <CampoForm etiqueta="Nombre" htmlFor="cat-nombre">
        <Input id="cat-nombre" name="nombre" required defaultValue={categoria?.nombre} className="h-10" />
      </CampoForm>
      <CampoForm etiqueta="Descripción" htmlFor="cat-desc">
        <Textarea id="cat-desc" name="descripcion" rows={3} defaultValue={categoria?.descripcion ?? ""} />
      </CampoForm>
      {opcionesPadre.length > 0 && (
        <CampoForm etiqueta="Categoría superior (opcional)" htmlFor="cat-padre" ayuda="Permite organizar subcategorías.">
          <select id="cat-padre" name="padreId" defaultValue={categoria?.padre_id ?? ""} className={claseControl}>
            <option value="">Ninguna (categoría principal)</option>
            {opcionesPadre.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </CampoForm>
      )}
      <CampoForm etiqueta="Imagen representativa (URL opcional)" htmlFor="cat-img">
        <Input id="cat-img" name="imagenUrl" type="url" defaultValue={categoria?.imagen_url ?? ""} placeholder="https://…" className="h-10" />
      </CampoForm>
    </DialogoFormulario>
  );
}

export function DialogoCupon({ cursos = [] }: { cursos?: { id: string; titulo: string }[] }) {
  return (
    <DialogoFormulario disparador={<><PlusIcon /> Nuevo cupón</>} titulo="Nuevo cupón" descripcion="Código promocional aplicable en la inscripción en línea." accion={crearCupon} textoEnviar="Crear cupón">
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm etiqueta="Código" htmlFor="cu-codigo">
          <Input id="cu-codigo" name="codigo" required placeholder="PEDSAR15" className="h-10 font-mono uppercase" />
        </CampoForm>
        <CampoForm etiqueta="Descuento (%)" htmlFor="cu-pct">
          <Input id="cu-pct" name="porcentaje" type="number" min={1} max={100} defaultValue={10} className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Vigente hasta" htmlFor="cu-vig">
          <Input id="cu-vig" name="vigencia" type="date" required className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Límite de usos" htmlFor="cu-usos" ayuda="Vacío = ilimitado">
          <Input id="cu-usos" name="usos" type="number" min={1} className="h-10" />
        </CampoForm>
      </div>
      {/* HU-32 · Cursos a los que aplica; sin marcar ninguno, vale para todos. */}
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">Cursos a los que aplica</legend>
        <p className="mt-0.5 text-xs text-muted-foreground">Si no marcas ninguno, el cupón vale para todos los cursos.</p>
        <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2">
          {cursos.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted">
              <input type="checkbox" name="cursos" value={c.id} className="size-4" />
              <span className="min-w-0 truncate">{c.titulo}</span>
            </label>
          ))}
          {!cursos.length && <p className="px-1.5 py-1 text-sm text-muted-foreground">No hay cursos registrados.</p>}
        </div>
      </fieldset>
    </DialogoFormulario>
  );
}

export function DialogoUsuario() {
  return (
    <DialogoFormulario
      disparador={<><UserPlusIcon /> Nuevo usuario</>}
      titulo="Nuevo usuario"
      descripcion="Le enviaremos un correo de invitación para que cree su contraseña."
      accion={invitarUsuario}
      textoEnviar="Enviar invitación"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm etiqueta="Nombres" htmlFor="u-nom">
          <Input id="u-nom" name="nombres" required className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Apellidos" htmlFor="u-ape">
          <Input id="u-ape" name="apellidos" required className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Correo electrónico" htmlFor="u-correo" className="sm:col-span-2">
          <Input id="u-correo" name="correo" type="email" required className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Rol" htmlFor="u-rol">
          <select id="u-rol" name="rol" defaultValue="instructor" className={claseControl}>
            <option value="estudiante">Estudiante</option>
            <option value="instructor">Instructor</option>
            <option value="administrador">Administrador</option>
          </select>
        </CampoForm>
        <CampoForm etiqueta="Especialidad" htmlFor="u-esp" ayuda="Solo instructores">
          <Input id="u-esp" name="especialidad" className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Biografía" htmlFor="u-bio" ayuda="Solo instructores · se muestra en el detalle de sus cursos (hasta 600 caracteres)" className="sm:col-span-2">
          <Textarea id="u-bio" name="biografia" rows={3} maxLength={600} placeholder="Formación, experiencia y lo que enseña" />
        </CampoForm>
      </div>
    </DialogoFormulario>
  );
}

export interface UsuarioEditable {
  id: string;
  nombres: string;
  apellidos: string;
  correo: string;
  rol: string;
  telefono: string | null;
  documento: string | null;
  especialidad: string | null;
  biografia: string | null;
  certificaciones: string | null;
}

/** HU-03 · Edición de los datos de un usuario por el administrador. */
export function DialogoEditarUsuario({ usuario }: { usuario: UsuarioEditable }) {
  const p = `eu-${usuario.id}`;
  const esPersonal = usuario.rol !== "estudiante";
  return (
    <DialogoFormulario
      disparador={
        <>
          <PencilIcon />
          <span className="sr-only">Editar a {`${usuario.nombres} ${usuario.apellidos}`.trim() || usuario.correo}</span>
        </>
      }
      varianteDisparador="ghost"
      tamanoDisparador="icon-sm"
      claseDisparador="text-muted-foreground"
      titulo="Editar usuario"
      descripcion={`${usuario.correo} · el correo es el acceso de la cuenta y no se cambia aquí.`}
      accion={editarUsuario}
    >
      <input type="hidden" name="id" value={usuario.id} />
      {/* La key remonta los campos cuando cambian los datos guardados (los defaultValue no se actualizan solos). */}
      <div key={JSON.stringify(usuario)} className="grid gap-4 sm:grid-cols-2">
        <CampoForm etiqueta="Nombres" htmlFor={`${p}-nom`}>
          <Input id={`${p}-nom`} name="nombres" required minLength={2} maxLength={80} defaultValue={usuario.nombres} className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Apellidos" htmlFor={`${p}-ape`}>
          <Input id={`${p}-ape`} name="apellidos" required minLength={2} maxLength={80} defaultValue={usuario.apellidos} className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Celular" htmlFor={`${p}-tel`} ayuda="9 dígitos, empieza con 9">
          <Input id={`${p}-tel`} name="telefono" inputMode="tel" defaultValue={usuario.telefono ?? ""} className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="DNI o CE" htmlFor={`${p}-doc`}>
          <Input id={`${p}-doc`} name="documento" maxLength={12} defaultValue={usuario.documento ?? ""} className="h-10" />
        </CampoForm>
        {esPersonal && (
          <>
            <CampoForm etiqueta="Especialidad" htmlFor={`${p}-esp`} className="sm:col-span-2">
              <Input id={`${p}-esp`} name="especialidad" maxLength={120} defaultValue={usuario.especialidad ?? ""} className="h-10" />
            </CampoForm>
            <CampoForm etiqueta="Biografía" htmlFor={`${p}-bio`} ayuda="Se muestra en el detalle de sus cursos (hasta 600 caracteres)" className="sm:col-span-2">
              <Textarea id={`${p}-bio`} name="biografia" rows={3} maxLength={600} defaultValue={usuario.biografia ?? ""} />
            </CampoForm>
            <CampoForm etiqueta="Certificaciones" htmlFor={`${p}-cert`} ayuda="Una por línea · se muestran en el detalle de sus cursos" className="sm:col-span-2">
              <Textarea id={`${p}-cert`} name="certificaciones" rows={3} maxLength={600} defaultValue={usuario.certificaciones ?? ""} />
            </CampoForm>
          </>
        )}
      </div>
    </DialogoFormulario>
  );
}

/** HU-54 · Duplicar un curso, eligiendo si se copian también sus contenidos. */
export function DialogoDuplicarCurso({ id, titulo }: { id: string; titulo: string }) {
  return (
    <DialogoFormulario
      disparador={
        <>
          <CopyIcon />
          <span className="sr-only">Duplicar {titulo}</span>
        </>
      }
      varianteDisparador="ghost"
      tamanoDisparador="icon-sm"
      titulo="Duplicar curso"
      descripcion={`Se creará «${titulo} (copia)» en borrador, con los mismos datos y módulos.`}
      accion={duplicarCurso}
      textoEnviar="Duplicar"
    >
      <input type="hidden" name="id" value={id} />
      <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
        <input type="checkbox" name="contenidos" defaultChecked className="mt-0.5 size-4" />
        <span>
          <span className="font-medium">Copiar también los contenidos</span>
          <span className="block text-muted-foreground">Videos, PDF y enlaces de cada módulo. Sin esta opción, los módulos quedan vacíos.</span>
        </span>
      </label>
    </DialogoFormulario>
  );
}

/** HU-51 · Rol de instructor temporal para un estudiante (auxiliar docente). */
export function DialogoRolTemporal({ id, nombre }: { id: string; nombre: string }) {
  const p = `rt-${id}`;
  return (
    <DialogoFormulario
      disparador={
        <>
          <CalendarClockIcon />
          <span className="sr-only">Asignar rol temporal a {nombre}</span>
        </>
      }
      varianteDisparador="ghost"
      tamanoDisparador="icon-sm"
      claseDisparador="text-muted-foreground"
      titulo="Rol de instructor temporal"
      descripcion={`${nombre} tendrá el rol de instructor entre estas fechas y volverá a ser estudiante automáticamente al terminar. Se le notificará cada cambio.`}
      accion={programarRolTemporal}
      textoEnviar="Asignar rol temporal"
    >
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm etiqueta="Desde" htmlFor={`${p}-desde`} ayuda="Vacío = desde ahora (hora de Lima)">
          <Input id={`${p}-desde`} name="desde" type="datetime-local" className="h-10" />
        </CampoForm>
        <CampoForm etiqueta="Hasta" htmlFor={`${p}-hasta`}>
          <Input id={`${p}-hasta`} name="hasta" type="datetime-local" required className="h-10" />
        </CampoForm>
      </div>
      <CampoForm etiqueta="Motivo" htmlFor={`${p}-motivo`}>
        <Textarea id={`${p}-motivo`} name="motivo" rows={2} required minLength={3} maxLength={300} placeholder="Ej. Auxiliar docente del curso de Excel avanzado, grupo de diciembre." />
      </CampoForm>
      <p className="text-xs text-muted-foreground">
        Mientras dure, usará el portal del instructor. Sus inscripciones se conservan y vuelve a verlas al terminar el periodo. Asígnale los cursos desde
        «Cursos».
      </p>
    </DialogoFormulario>
  );
}
