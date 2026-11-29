import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import { opcionesSesion, sinRecordar } from "./recordar";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 * Actúa con la sesión del usuario, por lo que respeta las políticas RLS.
 *
 * `recordar` (HU-02) lo fija el login; si se omite, se respeta la marca que
 * dejó la persona al ingresar.
 */
export async function createClient(opciones?: { recordar?: boolean }) {
  const cookieStore = await cookies();
  const recordar = opciones?.recordar ?? !sinRecordar(cookieStore.getAll());

  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, opcionesSesion(options, recordar)),
            );
          } catch {
            // Llamado desde un Server Component: el proxy ya refresca la sesión.
          }
        },
      },
    },
  );
}
