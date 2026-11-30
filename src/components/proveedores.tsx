"use client";

import { ThemeProvider } from "next-themes";
import { RegistroPwa } from "@/components/pwa";

/** Proveedores de cliente comunes a toda la app (tema claro / oscuro). */
export function Proveedores({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange storageKey="pedsar-tema">
      {children}
      <RegistroPwa />
    </ThemeProvider>
  );
}
