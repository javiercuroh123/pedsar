"use client";

import { LogOutIcon } from "lucide-react";
import { useTransition } from "react";
import { cerrarSesionLimpia } from "@/components/pwa";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** Solicita confirmación antes de limpiar el dispositivo y cerrar la sesión. */
export function DialogoCerrarSesion({
  trigger,
  abierto,
  onOpenChange,
  children,
}: {
  trigger?: React.ReactElement;
  abierto?: boolean;
  onOpenChange?: (abierto: boolean) => void;
  children?: React.ReactNode;
}) {
  const [saliendo, iniciar] = useTransition();

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      {children}
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>¿Deseas cerrar sesión?</DialogTitle>
          <DialogDescription>Tendrás que volver a ingresar con tu correo y contraseña para acceder a tu cuenta.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={saliendo} />}>Cancelar</DialogClose>
          <Button type="button" variant="destructive" disabled={saliendo} onClick={() => iniciar(() => cerrarSesionLimpia())}>
            <LogOutIcon />
            {saliendo ? "Cerrando sesión…" : "Sí, cerrar sesión"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
