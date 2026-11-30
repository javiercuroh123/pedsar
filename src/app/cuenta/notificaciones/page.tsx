import type { Metadata } from "next";
import Link from "next/link";
import { BellIcon, BellOffIcon, CheckCheckIcon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { BotonInstalarApp } from "@/components/pwa";
import { EncabezadoPagina, EstadoVacio, PestanasEnlace, Pildora } from "@/components/comunes";
import { actualizarCanalNotificacion, marcarTodasLeidas } from "@/features/notificaciones/acciones";
import { CATEGORIAS_NOTIFICACION, categoriaNotificacion } from "@/features/notificaciones/categorias";
import { ControlPush } from "@/features/notificaciones/control-push";
import { listarNotificaciones } from "@/features/notificaciones/consultas";
import { requireUsuario } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { formatearFechaHora } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notificaciones" };

const CANALES = [
  { v: "AMBOS", t: "Correo e in-app", d: "Recibe avisos en la campana y por correo electrónico." },
  { v: "IN_APP", t: "Solo en la plataforma", d: "Muestra recordatorios únicamente en la campana." },
  { v: "CORREO", t: "Solo por correo", d: "Envía recordatorios de sesiones y evaluaciones a tu correo." },
] as const;

// HU-51 · HU-21 · HU-41 · HU-64 · Notificaciones y recordatorios · HU-49 · Filtro por tipo · HU-39 · HU-62
export default async function CuentaNotificacionesPage({ searchParams }: PageProps<"/cuenta/notificaciones">) {
  const usuario = await requireUsuario();
  const { tipo } = await searchParams;
  const supabase = await createClient();
  const [notificaciones, { data: perfil }] = await Promise.all([
    listarNotificaciones(usuario.id, 100),
    supabase.from("perfiles").select("canal_notificacion, push_categorias").eq("id", usuario.id).maybeSingle(),
  ]);
  const canalActual = perfil?.canal_notificacion ?? "AMBOS";
  const noLeidas = notificaciones.filter((n) => !n.leida).length;
  const conCategoria = notificaciones.map((n) => ({ ...n, categoria: categoriaNotificacion(n) }));
  // Solo se ofrecen los tipos que el usuario tiene; un tipo desconocido muestra todas.
  const presentes = CATEGORIAS_NOTIFICACION.filter((c) => conCategoria.some((n) => n.categoria === c.valor));
  const activa = presentes.find((c) => c.valor === tipo)?.valor ?? "todas";
  const visibles = activa === "todas" ? conCategoria : conCategoria.filter((n) => n.categoria === activa);
  const etiquetaCategoria = (v: string) => CATEGORIAS_NOTIFICACION.find((c) => c.valor === v)?.etiqueta ?? "";

  return (
    <div className="space-y-6">
      <EncabezadoPagina eyebrow="Cuenta" titulo="Notificaciones" descripcion="Avisos por correo e in-app sobre sesiones, evaluaciones y pagos.">
        {noLeidas > 0 && (
          <BotonAccion accion={marcarTodasLeidas} campos={{}} variant="outline">
            <CheckCheckIcon /> Marcar todo como leído
          </BotonAccion>
        )}
      </EncabezadoPagina>

      <section className="rounded-2xl border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold">Canal preferido para recordatorios</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Elige cómo recibir recordatorios automáticos (1 h antes de tus sesiones y 24 h antes del cierre de evaluaciones).
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {CANALES.map((c) => (
            <BotonAccion
              key={c.v}
              accion={actualizarCanalNotificacion}
              campos={{ canal: c.v }}
              variant={canalActual === c.v ? "default" : "outline"}
              size="sm"
              title={c.d}
            >
              {c.t}
            </BotonAccion>
          ))}
        </div>
      </section>
      {/* HU-62 · Push en este dispositivo · HU-39 · App instalable */}
      <section className="grid gap-6 rounded-2xl border bg-card p-5 shadow-xs lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <h2 className="text-sm font-semibold">Notificaciones push</h2>
          <p className="mt-1 mb-3 text-xs text-muted-foreground">
            Recibe los avisos en el navegador o en el celular aunque no tengas PEDSAR abierto. Se activan en cada dispositivo.
          </p>
          <ControlPush clavePublica={publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY} categorias={perfil?.push_categorias ?? CATEGORIAS_NOTIFICACION.map((c) => c.valor)} />
        </div>
        <div className="rounded-xl bg-muted/50 p-4">
          <h2 className="text-sm font-semibold">App en tu celular</h2>
          <p className="mt-1 mb-3 text-xs text-muted-foreground">Instala PEDSAR como una app para abrirla desde la pantalla de inicio, sin buscar la página.</p>
          <BotonInstalarApp variante="ayuda" className="text-xs text-muted-foreground" />
        </div>
      </section>
      {presentes.length > 1 && (
        <PestanasEnlace
          activa={activa}
          items={[
            { valor: "todas", etiqueta: <>Todas <span className="font-mono text-xs text-muted-foreground">{conCategoria.length}</span></>, href: "/cuenta/notificaciones" },
            ...presentes.map((c) => ({
              valor: c.valor,
              etiqueta: (
                <>
                  {c.etiqueta} <span className="font-mono text-xs text-muted-foreground">{conCategoria.filter((n) => n.categoria === c.valor).length}</span>
                </>
              ),
              href: `/cuenta/notificaciones?tipo=${c.valor}`,
            })),
          ]}
        />
      )}
      {visibles.length ? (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
          {visibles.map((n) => (
            <li key={n.id} className={cn("flex gap-4 px-5 py-4", !n.leida && "bg-brand-50/60 dark:bg-brand-500/5")}>
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                <BellIcon className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                {n.enlace ? (
                  <Link href={n.enlace} className="text-sm font-medium hover:text-primary">
                    {n.mensaje}
                  </Link>
                ) : (
                  <p className="text-sm font-medium">{n.mensaje}</p>
                )}
                <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  {formatearFechaHora(n.fecha_envio)}
                  <Pildora color="indigo">{etiquetaCategoria(n.categoria)}</Pildora>
                  <Pildora>{n.tipo === "CORREO" ? "Correo" : "In-app"}</Pildora>
                </p>
              </div>
              {!n.leida && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-rose-500" aria-label="Sin leer" />}
            </li>
          ))}
        </ul>
      ) : (
        <EstadoVacio icono={BellOffIcon} titulo="No tienes notificaciones" descripcion="Aquí verás recordatorios de sesiones, evaluaciones y pagos." />
      )}
    </div>
  );
}
