import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, ScrollTextIcon, SearchIcon } from "lucide-react";
import { EncabezadoPagina, EstadoVacio, PanelTabla, Pildora, tabla, type ColorPildora } from "@/components/comunes";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uno } from "@/features/academico/consultas";
import { requireRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { etiquetaAccionAuditoria, formatearFechaHora, nombreCompleto } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Auditoría" };

const colorAccion = (a: string): ColorPildora =>
  /FALLIDO|RECHAZAR|ELIMINAR|DESACTIVAR/.test(a) ? "rojo" : /CONFIRMAR|EMITIR|PUBLICAR|APROBAR|ACTIVAR/.test(a) ? "verde" : /PAGO|INSCRIPCION|REEMBOLSO/.test(a) ? "ambar" : "gris";

const esFecha = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const EVENTOS_POR_PAGINA = 20;

// HU-61 · Registro de actividad · HU-44
export default async function AdminAuditoriaPage({ searchParams }: PageProps<"/admin/auditoria">) {
  await requireRol("administrador");
  const { q, desde: d, hasta: h, pagina: p } = await searchParams;
  const texto = typeof q === "string" ? q.trim().toLowerCase() : "";
  const desde = esFecha(d) ? d : "";
  const hasta = esFecha(h) ? h : "";
  const supabase = await createClient();

  let consulta = supabase
    .from("registro_actividad")
    .select("id, accion, detalle, direccion_ip, fecha_hora, usuario:perfiles(nombres, apellidos, correo, rol)")
    .order("fecha_hora", { ascending: false })
    .limit(300);
  if (desde) consulta = consulta.gte("fecha_hora", `${desde}T00:00:00-05:00`);
  if (hasta) consulta = consulta.lte("fecha_hora", `${hasta}T23:59:59-05:00`);

  const { data } = await consulta;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eventosFiltrados = ((data ?? []) as any[]).filter(
    (e) => !texto || `${e.accion} ${etiquetaAccionAuditoria(e.accion)} ${JSON.stringify(e.detalle ?? "")} ${JSON.stringify(e.usuario ?? "")}`.toLowerCase().includes(texto),
  );
  const totalPaginas = Math.max(1, Math.ceil(eventosFiltrados.length / EVENTOS_POR_PAGINA));
  const paginaSolicitada = typeof p === "string" ? Number.parseInt(p, 10) : 1;
  const pagina = Math.min(totalPaginas, Math.max(1, Number.isFinite(paginaSolicitada) ? paginaSolicitada : 1));
  const inicio = (pagina - 1) * EVENTOS_POR_PAGINA;
  const eventos = eventosFiltrados.slice(inicio, inicio + EVENTOS_POR_PAGINA);
  const filtros = {
    ...(texto && { q: texto }),
    ...(desde && { desde }),
    ...(hasta && { hasta }),
  };
  const queryExportar = new URLSearchParams(filtros).toString();
  const urlPagina = (destino: number) => {
    const params = new URLSearchParams(filtros);
    if (destino > 1) params.set("pagina", String(destino));
    const query = params.toString();
    return `/admin/auditoria${query ? `?${query}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <EncabezadoPagina eyebrow="Sistema" titulo="Registro de actividad" descripcion="Auditoría de acciones críticas del sistema (últimos 300 eventos).">
        <a href={`/admin/auditoria/exportar${queryExportar ? `?${queryExportar}` : ""}`} className={buttonVariants({ variant: "outline" })}>
          <DownloadIcon /> Exportar CSV
        </a>
      </EncabezadoPagina>
      <Form action="/admin/auditoria" className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" type="search" defaultValue={texto} placeholder="Buscar por usuario, acción o detalle" className="h-9 bg-card pl-9" aria-label="Buscar en la auditoría" />
        </div>
        <Input name="desde" type="date" defaultValue={desde} className="h-9 w-40 bg-card" aria-label="Desde" />
        <Input name="hasta" type="date" defaultValue={hasta} className="h-9 w-40 bg-card" aria-label="Hasta" />
        <button type="submit" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Filtrar
        </button>
        {(texto || desde || hasta) && (
          <Link href="/admin/auditoria" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            Limpiar
          </Link>
        )}
      </Form>
      {eventos.length ? (
        <>
          <PanelTabla>
            <table className={cn(tabla.table, "min-w-245")}>
              <thead className={tabla.thead}>
                <tr>
                  <th className={tabla.th}>Fecha y hora</th>
                  <th className={tabla.th}>Usuario</th>
                  <th className={tabla.th}>Acción</th>
                  <th className={tabla.th}>Detalle</th>
                  <th className={tabla.th}>Dirección IP</th>
                </tr>
              </thead>
              <tbody>
                {eventos.map((e) => {
                  const u = uno<{ nombres: string; apellidos: string; correo: string; rol: string }>(e.usuario);
                  return (
                    <tr key={e.id} className={tabla.tr}>
                      <td className={cn(tabla.td, "font-mono text-xs whitespace-nowrap")}>{formatearFechaHora(e.fecha_hora)}</td>
                      <td className={tabla.td}>
                        <p className="text-sm">{u ? nombreCompleto(u) || u.correo : "Sistema"}</p>
                        <p className="text-xs text-muted-foreground capitalize">{u?.rol ?? "—"}</p>
                      </td>
                      <td className={tabla.td}>
                        <Pildora color={colorAccion(e.accion)} className="font-sans" title={`Código: ${e.accion}`}>
                          {etiquetaAccionAuditoria(e.accion)}
                        </Pildora>
                      </td>
                      <td className={cn(tabla.td, "max-w-md truncate font-mono text-xs text-muted-foreground")} title={e.detalle ? JSON.stringify(e.detalle) : undefined}>
                        {e.detalle
                          ? Object.entries(e.detalle as Record<string, unknown>)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(" · ")
                          : "—"}
                      </td>
                      <td className={cn(tabla.td, "font-mono text-xs")}>{e.direccion_ip ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </PanelTabla>
          <nav className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Paginación de auditoría">
            <p className="text-sm text-muted-foreground">
              Mostrando {inicio + 1}–{inicio + eventos.length} de {eventosFiltrados.length} eventos
            </p>
            <div className="flex items-center gap-3">
              {pagina > 1 ? (
                <Link href={urlPagina(pagina - 1)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Página anterior">
                  <ChevronLeftIcon /> Anterior
                </Link>
              ) : (
                <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")} aria-disabled="true">
                  <ChevronLeftIcon /> Anterior
                </span>
              )}
              <span className="text-sm whitespace-nowrap text-muted-foreground">
                Página {pagina} de {totalPaginas}
              </span>
              {pagina < totalPaginas ? (
                <Link href={urlPagina(pagina + 1)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Página siguiente">
                  Siguiente <ChevronRightIcon />
                </Link>
              ) : (
                <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")} aria-disabled="true">
                  Siguiente <ChevronRightIcon />
                </span>
              )}
            </div>
          </nav>
        </>
      ) : (
        <EstadoVacio icono={ScrollTextIcon} titulo="Sin eventos registrados" />
      )}
    </div>
  );
}
