"use client";

import { CircleAlertIcon, MailCheckIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { reenviarCodigo, verificarCodigo } from "./acciones";
import type { EstadoFormulario } from "./esquemas";

function Aviso({ estado }: { estado: EstadoFormulario }) {
  if (!estado.mensaje) return null;
  return (
    <p
      role="status"
      className={cn(
        "animar-escala flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm",
        estado.ok
          ? "bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300"
          : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
      )}
    >
      {estado.ok ? <MailCheckIcon className="mt-0.5 size-4 shrink-0" /> : <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />}
      {estado.mensaje}
    </p>
  );
}

/**
 * HU-44 · Verificación de la cuenta con el código de 6 dígitos del correo.
 * «Reenviar código» usa el mismo formulario (solo necesita el correo).
 */
export function VerificarCodigoForm({ correo }: { correo?: string }) {
  const [verificacion, verificar, verificando] = useActionState(verificarCodigo, {});
  const [reenvio, reenviar, reenviando] = useActionState(reenviarCodigo, {});
  const errorCorreo = verificacion.errores?.correo?.[0] ?? reenvio.errores?.correo?.[0];
  const errorCodigo = verificacion.errores?.codigo?.[0];
  // Se muestra solo el aviso del último botón pulsado (Enter también «pulsa» el principal).
  const [ultima, setUltima] = useState<"verificar" | "reenviar">("verificar");
  const aviso = ultima === "verificar" ? verificacion : reenvio;
  // Controlado: React limpia los campos no controlados tras cada envío.
  const [valorCorreo, setValorCorreo] = useState(correo ?? "");

  return (
    <form action={verificar} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="correo">Correo electrónico</Label>
        <Input
          id="correo"
          name="correo"
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          value={valorCorreo}
          onChange={(e) => setValorCorreo(e.target.value)}
          required
          aria-invalid={!!errorCorreo}
          aria-describedby={errorCorreo ? "correo-error" : undefined}
          className="h-10"
        />
        {errorCorreo && (
          <p id="correo-error" className="text-xs text-destructive">
            {errorCorreo}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="codigo">Código de verificación</Label>
        <Input
          id="codigo"
          name="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          placeholder="000000"
          required
          autoFocus={Boolean(correo)}
          aria-invalid={!!errorCodigo}
          aria-describedby={errorCodigo ? "codigo-error" : "codigo-ayuda"}
          className="h-12 text-center font-mono text-2xl tracking-[0.5em]"
        />
        {errorCodigo ? (
          <p id="codigo-error" className="text-xs text-destructive">
            {errorCodigo}
          </p>
        ) : (
          <p id="codigo-ayuda" className="text-xs text-muted-foreground">
            Son 6 dígitos. Revisa también la carpeta de spam o promociones.
          </p>
        )}
      </div>
      <Aviso estado={aviso} />
      <Button
        type="submit"
        onClick={() => setUltima("verificar")}
        className="h-11 w-full text-[0.95rem]"
        disabled={verificando || reenviando}
      >
        {verificando ? "Verificando…" : "Verificar y entrar"}
      </Button>
      <Button
        type="submit"
        variant="ghost"
        formAction={reenviar}
        formNoValidate
        onClick={() => setUltima("reenviar")}
        disabled={verificando || reenviando}
        className="h-10 w-full text-muted-foreground"
      >
        {reenviando ? "Enviando…" : "¿No te llegó? Reenviar código"}
      </Button>
    </form>
  );
}
