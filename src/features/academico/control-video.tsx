"use client";

import { createContext, useContext, useMemo, useRef, type RefObject } from "react";

/** Lo que el reproductor expone a otros componentes de la lección (HU-61). */
export interface ControlVideo {
  /** Segundo actual del video. */
  tiempo: () => number;
  /** Lleva el video a un segundo. */
  saltar: (segundo: number) => void;
}

const Contexto = createContext<{ control: RefObject<ControlVideo | null>; registrar: (c: ControlVideo | null) => void } | null>(null);

/** Envuelve la lección para que el panel de notas lea y mueva el tiempo del reproductor. */
export function ProveedorControlVideo({ children }: { children: React.ReactNode }) {
  const control = useRef<ControlVideo | null>(null);
  const valor = useMemo(
    () => ({
      control,
      registrar: (c: ControlVideo | null) => {
        control.current = c;
      },
    }),
    [],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useControlVideo = () => useContext(Contexto);
