"use client";

import { BookmarkPlusIcon, PlayIcon, StickyNoteIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { crearNotaVideo, eliminarNotaVideo, type NotaVideo } from "./acciones-video";
import { useControlVideo } from "./control-video";
import { formatearMinuto } from "./reproductor";

/**
 * HU-61 · Notas personales en un minuto del video de la lección. El minuto se
 * toma del reproductor al empezar a escribir (o al guardar, si no se fijó antes);
 * cada nota permite volver a ese momento del video.
 */
export function NotasVideo({ contenidoId, notasIniciales }: { contenidoId: number; notasIniciales: NotaVideo[] }) {
  const control = useControlVideo();
  const [notas, setNotas] = useState(notasIniciales);
  const [texto, setTexto] = useState("");
  const [segundo, setSegundo] = useState<number | null>(null);
  const [pendiente, iniciar] = useTransition();
  const ahora = () => Math.floor(control?.control.current?.tiempo() ?? 0);

  const guardar = () =>
    iniciar(async () => {
      const r = await crearNotaVideo({ contenidoId, segundo: segundo ?? ahora(), texto });
      if (!r.ok) {
        toast.error(r.mensaje);
        return;
      }
      setNotas((ns) => [...ns, r.nota].sort((a, b) => a.segundo - b.segundo || a.id - b.id));
      setTexto("");
      setSegundo(null);
      toast.success(`Nota guardada en ${formatearMinuto(r.nota.segundo)}`);
    });

  const borrar = (id: number) =>
    iniciar(async () => {
      const r = await eliminarNotaVideo(id);
      if (r.ok) setNotas((ns) => ns.filter((n) => n.id !== id));
      else toast.error("No se pudo eliminar la nota");
    });

  return (
    <section className="mt-6 rounded-2xl border bg-card p-4" aria-labelledby="titulo-notas">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titulo-notas" className="flex items-center gap-2 text-sm font-semibold">
          <StickyNoteIcon className="size-4 text-amber-500" /> Mis notas de este video
        </h2>
        <Link href="/estudiante/notas" className="text-xs font-medium text-primary hover:underline">
          Ver todas mis notas
        </Link>
      </div>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim()) guardar();
        }}
      >
        <Textarea
          value={texto}
          onChange={(e) => {
            // El minuto se fija al empezar a escribir: el video puede seguir corriendo.
            if (segundo === null && e.target.value.trim()) setSegundo(ahora());
            if (!e.target.value.trim()) setSegundo(null);
            setTexto(e.target.value);
          }}
          rows={2}
          maxLength={500}
          placeholder="Escribe una nota; se guardará en el minuto actual del video"
          aria-label="Nueva nota"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {segundo === null ? "Pausa el video donde quieras y escribe." : `Se guardará en el minuto ${formatearMinuto(segundo)}.`}
            {segundo !== null && (
              <button type="button" className="ml-2 font-medium text-primary hover:underline" onClick={() => setSegundo(ahora())}>
                Usar el minuto actual
              </button>
            )}
          </p>
          <Button type="submit" size="sm" disabled={pendiente || !texto.trim()}>
            <BookmarkPlusIcon /> Guardar nota
          </Button>
        </div>
      </form>
      {notas.length > 0 && (
        <ul className="mt-4 divide-y border-t">
          {notas.map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-2.5">
              <button
                type="button"
                onClick={() => control?.control.current?.saltar(n.segundo)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-50 px-2 py-1 font-mono text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300"
                aria-label={`Ir al minuto ${formatearMinuto(n.segundo)}`}
              >
                <PlayIcon className="size-3" /> {formatearMinuto(n.segundo)}
              </button>
              <p className="min-w-0 flex-1 text-sm whitespace-pre-line">{n.texto}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-red-600"
                onClick={() => borrar(n.id)}
                disabled={pendiente}
                aria-label="Eliminar nota"
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
