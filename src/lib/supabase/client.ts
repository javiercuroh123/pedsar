import { createBrowserClient, type CookieOptions } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import { opcionesSesion, sinRecordar } from "./recordar";

const decodificar = (valor: string) => {
  try {
    return valor.includes("%") ? decodeURIComponent(valor) : valor;
  } catch {
    return valor;
  }
};

/** Cookies visibles desde el navegador, como las lee @supabase/ssr por defecto. */
function leerCookies() {
  if (typeof document === "undefined") return [];
  return document.cookie
    .split(/;\s*/)
    .filter((par) => par.includes("="))
    .map((par) => {
      const i = par.indexOf("=");
      return { name: par.slice(0, i).trim(), value: decodificar(par.slice(i + 1).trim()) };
    });
}

/** Escribe una cookie con las mismas opciones que usa @supabase/ssr. */
function escribirCookie(nombre: string, valor: string, o: CookieOptions) {
  const partes = [`${nombre}=${encodeURIComponent(valor)}`, `Path=${o.path ?? "/"}`];
  if (o.maxAge !== undefined) partes.push(`Max-Age=${Math.floor(o.maxAge)}`);
  if (o.expires) partes.push(`Expires=${o.expires.toUTCString()}`);
  if (o.domain) partes.push(`Domain=${o.domain}`);
  if (o.sameSite) partes.push(`SameSite=${o.sameSite === true ? "Strict" : o.sameSite}`);
  if (o.secure) partes.push("Secure");
  document.cookie = partes.join("; ");
}

/**
 * Cliente de Supabase para Client Components ("use client").
 * Lee y escribe las cookies a mano para respetar «Recordar sesión» (HU-02):
 * sin esa opción, las cookies de sesión duran hasta cerrar el navegador.
 */
export function createClient() {
  return createBrowserClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: leerCookies,
        setAll(cookiesToSet) {
          const recordar = !sinRecordar(leerCookies());
          cookiesToSet.forEach(({ name, value, options }) => escribirCookie(name, value, opcionesSesion(options, recordar)));
        },
      },
    },
  );
}
