import "server-only";
import { EMPRESA } from "@/config/empresa";
import { serverEnv } from "@/lib/env.server";

/** Pago por Yape o Plin validado por el administrador (requiere celular de 9 dígitos y titular configurados). */
export function pagoManualHabilitado(): boolean {
  return (
    serverEnv.PAGO_MANUAL_HABILITADO &&
    /^9\d{8}$/.test(EMPRESA.pagoDirecto.celular.replace(/\s/g, "")) &&
    EMPRESA.pagoDirecto.titular.trim().length >= 3
  );
}
