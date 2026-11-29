import { ImageResponse } from "next/og";
import { esCertificadoDeAprobacion, formatearNota } from "@/config/academico";
import { verificarCertificado } from "@/features/certificacion/consultas";
import { formatearFecha } from "@/lib/formato";
import { publicEnv } from "@/lib/env";
import { EMBLEMA_PNG_BASE64 } from "@/lib/pdf/emblema";

/** Formatos para redes: horizontal (vista previa de LinkedIn, Facebook y WhatsApp) y cuadrado (estados, Instagram). */
const FORMATOS = {
  horizontal: { width: 1200, height: 630 },
  cuadrado: { width: 1080, height: 1080 },
} as const;

/**
 * HU-37 · Imagen del certificado para compartir en redes sociales:
 * GET /verificar/imagen/PED-2026-XXXXXXXX?formato=horizontal|cuadrado
 * Es pública como la verificación (mismos datos) y no lleva las firmas.
 */
export async function GET(request: Request, ctx: RouteContext<"/verificar/imagen/[codigo]">) {
  const codigo = (await ctx.params).codigo.trim().toUpperCase();
  const pedido = new URL(request.url).searchParams.get("formato");
  const formato = pedido === "cuadrado" ? "cuadrado" : "horizontal";
  const c = /^[A-Z0-9-]{6,40}$/.test(codigo) ? await verificarCertificado(codigo) : null;
  if (!c) return new Response("Certificado no encontrado", { status: 404 });

  const { width, height } = FORMATOS[formato];
  const cuadrado = formato === "cuadrado";
  const aprobacion = esCertificadoDeAprobacion(c.nota_final);
  const sitio = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/^https?:\/\//, "");
  const detalle = [`${c.duracion_horas} horas académicas`, aprobacion && c.nota_final !== null ? `Nota final ${formatearNota(c.nota_final)}/20` : null, formatearFecha(c.fecha_emision)]
    .filter(Boolean)
    .join("  ·  ");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: cuadrado ? 80 : 64,
          background: "linear-gradient(135deg, #1e1035 0%, #3b1d6e 55%, #6d28d9 100%)",
          color: "white",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${EMBLEMA_PNG_BASE64}`} width={64} height={64} style={{ borderRadius: 32 }} alt="" />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 36, letterSpacing: 2 }}>PEDSAR</span>
            <span style={{ fontSize: 20, color: "#c4b5fd" }}>Cursos y capacitaciones</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: cuadrado ? 28 : 18 }}>
          <span style={{ fontSize: 24, letterSpacing: 6, color: "#a5f3fc", textTransform: "uppercase" }}>
            {aprobacion ? "Certificado de aprobación" : "Certificado de participación"}
          </span>
          <span style={{ fontSize: cuadrado ? 76 : 64, lineHeight: 1.05 }}>{c.estudiante}</span>
          <span style={{ fontSize: cuadrado ? 40 : 34, color: "#ede9fe", lineHeight: 1.2 }}>{c.curso}</span>
          <span style={{ fontSize: 24, color: "#c4b5fd" }}>{detalle}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,0.25)", paddingTop: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 22 }}>
            {/* La fuente de next/og no trae el carácter del visto: va como SVG. */}
            <span style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 999, background: "#22c55e", color: "#052e16" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#052e16" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5L20 7" />
              </svg>
              Verificado
            </span>
            <span style={{ color: "#e9d5ff" }}>{`${sitio}/verificar`}</span>
          </div>
          <span style={{ fontSize: 22, letterSpacing: 2, color: "#e9d5ff" }}>{c.codigo_unico}</span>
        </div>
      </div>
    ),
    { width, height, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } },
  );
}
