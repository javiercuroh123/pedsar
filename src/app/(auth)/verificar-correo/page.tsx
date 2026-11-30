import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeftIcon, MailCheckIcon } from "lucide-react";
import { COOKIE_VERIFICAR } from "@/features/usuarios/esquemas";
import { VerificarCodigoForm } from "@/features/usuarios/formulario-verificar";

export const metadata: Metadata = { title: "Verifica tu correo" };

// HU-44 · Verificación de la cuenta con el código de 6 dígitos enviado al correo.
export default async function VerificarPage({ searchParams }: PageProps<"/verificar-correo">) {
  const { pendiente } = await searchParams;
  const correo = (await cookies()).get(COOKIE_VERIFICAR)?.value || undefined;
  return (
    <>
      <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Volver
      </Link>
      <span className="mt-6 grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
        <MailCheckIcon className="size-5" />
      </span>
      <h1 className="mt-5 text-[1.875rem] leading-tight font-semibold tracking-tight">Verifica tu correo</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">
        {pendiente
          ? "Tu cuenta aún no está activada. Escribe el código de 6 dígitos que te enviamos o pide uno nuevo."
          : "Te enviamos un código de 6 dígitos para activar tu cuenta. También puedes abrir el enlace del mismo correo."}{" "}
        El código vence en 24 horas.
      </p>
      <VerificarCodigoForm correo={correo} />
    </>
  );
}
