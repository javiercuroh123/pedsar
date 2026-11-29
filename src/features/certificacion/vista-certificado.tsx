import { esCertificadoDeAprobacion, formatearNota } from "@/config/academico";
import { publicEnv } from "@/lib/env";
import { formatearFecha } from "@/lib/formato";
import { trazadoQr, urlVerificacion } from "./qr";

export interface DatosCertificado {
  estudiante: string;
  curso: string;
  duracion_horas: number;
  fecha_emision: string;
  codigo_unico: string;
  instructor?: string | null;
  nota_final?: number | null;
}

/**
 * Representación visual del certificado (HU-11), con el mismo contenido que el PDF.
 * Escala con el ancho del contenedor (unidades cqw), así sirve como miniatura y como
 * vista completa.
 */
/** Imagen de la firma sobre la línea; sin ella se reserva el mismo alto para no mover el diseño. */
function ImagenFirma({ src }: { src?: string | null }) {
  return (
    <div className="flex items-end justify-center" style={{ height: "6cqw", marginBottom: ".3cqw" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="max-h-full max-w-[80%] object-contain" />}
    </div>
  );
}

/**
 * `firmas` (HU-11) son data URLs. La verificación pública no las recibe, para no
 * dejar las firmas a la vista de cualquiera que consulte un código.
 */
export function VistaCertificado({ datos, firmas }: { datos: DatosCertificado; firmas?: { gerencia?: string | null; instructor?: string | null } }) {
  const aprobacion = esCertificadoDeAprobacion(datos.nota_final);
  const qr = trazadoQr(urlVerificacion(publicEnv.NEXT_PUBLIC_SITE_URL, datos.codigo_unico));
  return (
    <div
      className="relative aspect-[1.414/1] w-full overflow-hidden rounded-xl border bg-white text-zinc-900 shadow-sm [container-type:inline-size]"
      role="img"
      aria-label={`Certificado de ${datos.estudiante} por el curso ${datos.curso}`}
    >
      <div className="absolute inset-0 bg-[radial-gradient(60%_60%_at_0%_0%,#ede9fe,transparent_70%),radial-gradient(50%_50%_at_100%_100%,#ffe4e6,transparent_70%)]" />
      <div className="absolute inset-[3%] rounded-md border-[0.4cqw] border-brand-700/80" />
      <div className="absolute inset-[4.4%] rounded-sm border border-brand-700/30" />
      <div className="relative flex h-full flex-col items-center justify-between px-[11%] py-[8%] text-center">
        <div className="flex items-center gap-[1.2cqw]" style={{ fontSize: "2.2cqw" }}>
          {/* Emblema redondo de PEDSAR, el mismo del sitio y de los PDF. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pedsar-emblema.webp" alt="" className="shrink-0 rounded-full" style={{ width: "3.8cqw", height: "3.8cqw" }} />
          <b className="tracking-tight">PEDSAR</b>
        </div>
        <div>
          <p className="font-semibold text-brand-700 uppercase" style={{ fontSize: "1.9cqw", letterSpacing: ".3em" }}>
            {aprobacion ? "Certificado de aprobación" : "Certificado de participación"}
          </p>
          <p className="text-zinc-500" style={{ fontSize: "1.7cqw", marginTop: "2.2cqw" }}>
            Otorgado a
          </p>
          <p className="font-bold tracking-tight" style={{ fontSize: "4.4cqw", lineHeight: 1.15, marginTop: ".8cqw" }}>
            {datos.estudiante}
          </p>
          <p className="mx-auto text-zinc-600" style={{ fontSize: "1.7cqw", maxWidth: "80%", marginTop: "1.6cqw" }}>
            {aprobacion ? "por haber aprobado el curso" : "por haber participado en el curso"} <b className="text-zinc-900">{datos.curso}</b>, con una
            duración de {datos.duracion_horas} horas académicas
            {aprobacion && ` y una nota final de ${formatearNota(datos.nota_final!)} sobre 20`}. Ica, {formatearFecha(datos.fecha_emision)}.
          </p>
        </div>
        <div className="grid w-full grid-cols-3 items-end" style={{ fontSize: "1.4cqw", gap: "4cqw" }}>
          <div>
            <ImagenFirma src={firmas?.gerencia} />
            <div className="border-t border-zinc-400" style={{ paddingTop: "1cqw" }}>
              Gerencia General
            </div>
            <div className="text-zinc-500">PEDSAR E.I.R.L.</div>
          </div>
          <div className="flex flex-col items-center">
            <div className="grid place-items-center rounded border border-zinc-200 bg-white" style={{ width: "9cqw", height: "9cqw" }}>
              <svg viewBox={`0 0 ${qr.modulos} ${qr.modulos}`} style={{ width: "7.4cqw", height: "7.4cqw" }} shapeRendering="crispEdges" aria-hidden>
                <path d={qr.d} fill="#18181b" />
              </svg>
            </div>
            <div className="font-mono" style={{ marginTop: ".8cqw" }}>
              {datos.codigo_unico}
            </div>
          </div>
          <div>
            <ImagenFirma src={datos.instructor ? firmas?.instructor : null} />
            <div className="border-t border-zinc-400" style={{ paddingTop: "1cqw" }}>
              {datos.instructor || "Coordinación académica"}
            </div>
            <div className="text-zinc-500">{datos.instructor ? "Instructor(a)" : "PEDSAR"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
