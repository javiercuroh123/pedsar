"use client";

import { FileUpIcon, PencilIcon, PlusIcon } from "lucide-react";
import { CampoForm, DialogoFormulario } from "@/components/dialogo-formulario";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LETRAS_OPCION, MAX_FILAS_IMPORTACION, type PreguntaBanco } from "./banco";
import { guardarPreguntaBanco, importarPreguntasBanco } from "./banco-acciones";

/** HU-57 · Alta o edición de una pregunta del banco. */
export function DialogoPreguntaBanco({ pregunta, categorias }: { pregunta?: PreguntaBanco; categorias: string[] }) {
  const p = `bp-${pregunta?.id ?? "nueva"}`;
  const opciones = Array.from({ length: 6 }, (_, i) => pregunta?.opciones[i] ?? "");
  return (
    <DialogoFormulario
      disparador={
        pregunta ? (
          <>
            <PencilIcon />
            <span className="sr-only">Editar pregunta</span>
          </>
        ) : (
          <>
            <PlusIcon /> Nueva pregunta
          </>
        )
      }
      varianteDisparador={pregunta ? "ghost" : "default"}
      tamanoDisparador={pregunta ? "icon-sm" : "default"}
      titulo={pregunta ? "Editar pregunta" : "Nueva pregunta"}
      descripcion="Escribe entre 2 y 6 opciones y marca la correcta. Las evaluaciones que ya usan esta pregunta no cambian."
      accion={guardarPreguntaBanco}
      className="sm:max-w-xl"
    >
      {pregunta && <input type="hidden" name="id" value={pregunta.id} />}
      {/* La key remonta los campos cuando cambian los datos guardados. */}
      <div key={JSON.stringify(pregunta ?? {})} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
          <CampoForm etiqueta="Categoría" htmlFor={`${p}-cat`} ayuda="Tema o módulo, para filtrarlas después">
            <Input id={`${p}-cat`} name="categoria" required maxLength={80} list={`${p}-categorias`} defaultValue={pregunta?.categoria ?? ""} className="h-10" />
            <datalist id={`${p}-categorias`}>
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </CampoForm>
          <CampoForm etiqueta="Puntos" htmlFor={`${p}-pts`}>
            <Input id={`${p}-pts`} name="puntaje" type="number" min={0.5} max={100} step={0.5} defaultValue={pregunta?.puntaje ?? 4} className="h-10" />
          </CampoForm>
        </div>
        <CampoForm etiqueta="Enunciado" htmlFor={`${p}-enun`}>
          <Textarea id={`${p}-enun`} name="enunciado" rows={2} required minLength={3} maxLength={1000} defaultValue={pregunta?.enunciado ?? ""} />
        </CampoForm>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Opciones (marca la correcta)</legend>
          {opciones.map((o, i) => (
            <label key={i} className="flex items-center gap-3">
              <input
                type="radio"
                name="correcta"
                value={i}
                defaultChecked={pregunta ? pregunta.correcta === i : i === 0}
                className="size-4"
                aria-label={`La opción ${LETRAS_OPCION[i]} es la correcta`}
              />
              <span className="w-4 font-mono text-xs text-muted-foreground">{LETRAS_OPCION[i]}</span>
              <Input name={`opcion${i}`} defaultValue={o} maxLength={300} placeholder={i < 2 ? `Opción ${LETRAS_OPCION[i]}` : `Opción ${LETRAS_OPCION[i]} (opcional)`} className="h-9" />
            </label>
          ))}
        </fieldset>
      </div>
    </DialogoFormulario>
  );
}

/** HU-57 · Importación de preguntas desde Excel o CSV con la plantilla. */
export function DialogoImportarBanco() {
  return (
    <DialogoFormulario
      disparador={
        <>
          <FileUpIcon /> Importar Excel
        </>
      }
      varianteDisparador="outline"
      titulo="Importar preguntas desde Excel"
      descripcion={`Usa la plantilla: una pregunta por fila con su categoría, de 2 a 6 opciones, la letra de la correcta y el puntaje. Hasta ${MAX_FILAS_IMPORTACION} preguntas por archivo; las filas con errores se omiten y se avisa cuáles.`}
      accion={importarPreguntasBanco}
      textoEnviar="Importar"
    >
      <CampoForm etiqueta="Archivo (.xlsx o .csv, hasta 2 MB)" htmlFor="bp-archivo">
        <Input id="bp-archivo" name="archivo" type="file" required accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="h-10" />
      </CampoForm>
      <a href="/instructor/banco/plantilla" className="inline-block text-sm font-medium text-primary hover:underline">
        Descargar la plantilla de Excel
      </a>
    </DialogoFormulario>
  );
}
