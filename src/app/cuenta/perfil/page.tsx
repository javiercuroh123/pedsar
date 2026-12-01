import type { Metadata } from "next";
import Link from "next/link";
import { DownloadIcon, MailIcon, ShieldAlertIcon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { EncabezadoPagina, PestanasEnlace } from "@/components/comunes";
import { buttonVariants } from "@/components/ui/button";
import { EMPRESA } from "@/config/empresa";
import { aDataUrl, leerFirma } from "@/features/certificacion/firmas";
import { SeccionFirma } from "@/features/certificacion/seccion-firma";
import { insigniasDe } from "@/features/logros/consultas";
import { GrillaInsignias } from "@/features/logros/insignia";
import { enviarMisDatosPorCorreo } from "@/features/usuarios/acciones-datos";
import { FormularioPerfil } from "@/features/usuarios/formulario-perfil";
import { SeccionContrasena } from "@/features/usuarios/seccion-contrasena";
import { requireUsuario } from "@/lib/auth";
import { ETIQUETA_ROL } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mi perfil" };

const PESTANAS = [
  { valor: "datos", etiqueta: "Datos personales", href: "/cuenta/perfil" },
  { valor: "seguridad", etiqueta: "Seguridad", href: "/cuenta/perfil?tab=seguridad" },
  { valor: "privacidad", etiqueta: "Privacidad y datos", href: "/cuenta/perfil?tab=privacidad" },
];

// HU-15 · Perfil (HU-34 biografía del instructor) · HU-13 · Contraseña · HU-44 · Datos personales (Ley N.º 29733)
export default async function CuentaPerfilPage({ searchParams }: PageProps<"/cuenta/perfil">) {
  const usuario = await requireUsuario();
  const { tab } = await searchParams;
  const activa = PESTANAS.some((p) => p.valor === tab) ? (tab as string) : "datos";
  const supabase = await createClient();
  const esStaff = usuario.rol !== "estudiante";
  const [{ data: extra }, firma, insignias] = await Promise.all([
    supabase.from("perfiles").select("telefono, documento, fecha_nacimiento, biografia, certificaciones").eq("id", usuario.id).single(),
    // HU-11 · Firma del personal para los certificados de sus cursos.
    esStaff && activa === "datos" ? leerFirma({ usuarioId: usuario.id }) : Promise.resolve(null),
    // HU-35 · Las insignias se muestran en el perfil del estudiante.
    !esStaff && activa === "datos" ? insigniasDe(usuario.id) : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-6">
      <EncabezadoPagina eyebrow="Cuenta" titulo="Mi perfil" descripcion="Datos personales, seguridad y privacidad de tu cuenta." />
      <PestanasEnlace items={PESTANAS} activa={activa} />
      <div className="max-w-3xl">
        {activa === "datos" && (
          <div className="space-y-6">
            <FormularioPerfil
              id={usuario.id}
              nombres={usuario.nombres}
              apellidos={usuario.apellidos}
              correo={usuario.correo}
              telefono={extra?.telefono ?? null}
              fechaNacimiento={extra?.fecha_nacimiento ?? null}
              documento={extra?.documento ?? null}
              especialidad={usuario.especialidad}
              biografia={extra?.biografia ?? null}
              certificaciones={extra?.certificaciones ?? null}
              avatar={usuario.avatar_url}
              esStaff={esStaff}
              etiquetaRol={ETIQUETA_ROL[usuario.rol]}
            />
            {insignias && (
              <section className="rounded-2xl border bg-card p-6 shadow-xs">
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="font-semibold">Mis insignias</h2>
                  <Link href="/estudiante/logros" className="text-sm font-medium text-primary hover:underline">
                    Ver logros y ranking
                  </Link>
                </div>
                {insignias.size ? (
                  <GrillaInsignias obtenidas={insignias} soloGanadas />
                ) : (
                  <p className="text-sm text-muted-foreground">Aún no tienes insignias. Completa tu primera lección para ganar la primera.</p>
                )}
              </section>
            )}
            {esStaff && (
              <SeccionFirma
                destino="propia"
                titulo="Firma para certificados"
                descripcion="Se imprime sobre tu nombre en los certificados de los cursos que dictas."
                actual={aDataUrl(firma)}
              />
            )}
          </div>
        )}
        {activa === "seguridad" && <SeccionContrasena />}
        {activa === "privacidad" && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold">Exportar mis datos</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Descarga una copia de tus datos personales, inscripciones y pagos, o recíbela como adjunto en {usuario.correo} (Ley N.º 29733).
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <a href="/cuenta/exportar" className={buttonVariants({ variant: "outline" })}>
                  <DownloadIcon /> Descargar JSON
                </a>
                {/* HU-42 · Envío de la copia al correo de la cuenta */}
                <BotonAccion accion={enviarMisDatosPorCorreo} campos={{}} variant="outline">
                  <MailIcon /> Enviar a mi correo
                </BotonAccion>
              </div>
            </div>
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-6 dark:border-red-500/30 dark:bg-red-500/5">
              <h2 className="flex items-center gap-2 font-semibold text-red-700 dark:text-red-400">
                <ShieldAlertIcon className="size-4" /> Eliminar cuenta
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Se eliminarán tus datos personales de forma permanente. Los comprobantes emitidos se conservan según la normativa tributaria.
              </p>
              <a
                href={`mailto:${EMPRESA.correo}?subject=${encodeURIComponent("Solicitud de eliminación de cuenta")}&body=${encodeURIComponent(`Solicito eliminar mi cuenta (${usuario.correo}).`)}`}
                className={buttonVariants({ variant: "destructive", className: "mt-4" })}
              >
                Solicitar eliminación
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
