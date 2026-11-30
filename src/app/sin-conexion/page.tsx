import type { Metadata } from "next";
import Link from "next/link";
import { LogoMarca } from "@/components/layout/logo";
import { MaterialesSinConexion } from "@/features/academico/materiales-sin-conexion";

export const metadata: Metadata = { title: "Materiales sin conexión", robots: { index: false } };

/**
 * HU-38 · HU-39 · Página que el service worker guarda y muestra cuando no hay
 * internet. Es estática y no lleva datos de la cuenta: todo lo lee del dispositivo.
 */
export default function SinConexionPage() {
  return (
    <main id="contenido" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">
      <div className="mb-6 flex items-center gap-3">
        <LogoMarca />
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">PEDSAR</p>
          <h1 className="text-2xl font-semibold tracking-tight">Materiales sin conexión</h1>
        </div>
      </div>
      <p className="mb-6 text-sm text-muted-foreground">
        Aquí están los PDF que guardaste en este dispositivo para estudiar sin internet. Se borran al cerrar sesión.{" "}
        <Link href="/abrir" className="font-medium text-primary hover:underline">
          Volver a la plataforma
        </Link>
      </p>
      <MaterialesSinConexion />
    </main>
  );
}
