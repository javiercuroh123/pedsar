"use client";

import { LibraryIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { claseControl } from "@/components/dialogo-formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LETRAS_OPCION, type PreguntaBanco } from "./banco";

/**
 * HU-57 · Selector de preguntas del banco dentro del constructor de evaluaciones.
 * Las elegidas se copian a la evaluación y se pueden ajustar antes de publicar.
 */
export function SelectorBanco({ banco, alAgregar }: { banco: PreguntaBanco[]; alAgregar: (preguntas: PreguntaBanco[]) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [elegidas, setElegidas] = useState<Set<number>>(new Set());
  const [categoria, setCategoria] = useState("");
  const [texto, setTexto] = useState("");
  const categorias = useMemo(() => [...new Set(banco.map((p) => p.categoria))].sort((a, b) => a.localeCompare(b, "es")), [banco]);
  const visibles = banco.filter((p) => (!categoria || p.categoria === categoria) && (!texto.trim() || p.enunciado.toLowerCase().includes(texto.trim().toLowerCase())));

  const alternar = (id: number) =>
    setElegidas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const todasVisibles = visibles.length > 0 && visibles.every((p) => elegidas.has(p.id));

  const agregar = () => {
    alAgregar(banco.filter((p) => elegidas.has(p.id)));
    setElegidas(new Set());
    setAbierto(false);
  };

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger render={<Button variant="ghost" />}>
        <LibraryIcon /> Banco de preguntas
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Agregar desde el banco</DialogTitle>
          <DialogDescription>Las preguntas se copian a esta evaluación; puedes ajustarlas antes de publicar sin cambiar el banco.</DialogDescription>
        </DialogHeader>
        {!banco.length ? (
          <p className="rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">
            Tu banco está vacío.{" "}
            <Link href="/instructor/banco" className="font-medium text-primary hover:underline">
              Agrega o importa preguntas
            </Link>{" "}
            para reutilizarlas aquí.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Input value={texto} onChange={(e) => setTexto(e.target.value)} type="search" placeholder="Buscar en enunciados" aria-label="Buscar en el banco" className="h-9 min-w-0 flex-1" />
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoría" className={cn(claseControl, "h-9 w-48")}>
                <option value="">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="size-4"
                checked={todasVisibles}
                onChange={() =>
                  setElegidas((s) => {
                    const n = new Set(s);
                    visibles.forEach((p) => (todasVisibles ? n.delete(p.id) : n.add(p.id)));
                    return n;
                  })
                }
              />
              Seleccionar las {visibles.length} visibles
            </label>
            <ul className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {visibles.map((p) => (
                <li key={p.id}>
                  <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm", elegidas.has(p.id) && "border-primary bg-brand-50/60 dark:bg-brand-500/10")}>
                    <input type="checkbox" className="mt-0.5 size-4" checked={elegidas.has(p.id)} onChange={() => alternar(p.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-muted-foreground">
                        {p.categoria} · {p.puntaje} pts · correcta: {LETRAS_OPCION[p.correcta]}
                      </span>
                      <span className="mt-0.5 block font-medium">{p.enunciado}</span>
                    </span>
                  </label>
                </li>
              ))}
              {!visibles.length && <li className="py-6 text-center text-sm text-muted-foreground">Ninguna pregunta coincide.</li>}
            </ul>
          </>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setAbierto(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={agregar} disabled={!elegidas.size}>
            Agregar {elegidas.size || ""} pregunta(s)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
