"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Maximize2, X } from "lucide-react";

/**
 * Tarjeta compacta que se "abre" en grande: vistazo primero, detalle a pedido.
 * El detalle vive en un <dialog> nativo (foco atrapado, Esc cierra, el resto
 * de la página queda inerte) y aparece con una animación corta desde el centro.
 */
export function ZoomTile({
  title,
  question,
  kpi,
  caption,
  mini,
  href,
  hrefLabel,
  children,
  tone = "neutral",
}: {
  title: string;
  question: string;
  kpi: ReactNode;
  caption?: ReactNode;
  mini?: ReactNode;
  href?: string;
  hrefLabel?: string;
  children: ReactNode;
  tone?: "neutral" | "good" | "watch" | "act";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = () => ref.current?.showModal();
  const close = () => ref.current?.close();
  const accent = { neutral: "before:bg-chart-1", good: "before:bg-ok", watch: "before:bg-warn", act: "before:bg-bad" }[tone];
  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className={`card group relative flex h-full flex-col gap-3 overflow-hidden p-5 text-left transition-all duration-200 ease-[var(--ease-float)] before:absolute before:inset-y-0 before:left-0 before:w-1 ${accent} hover:-translate-y-0.5 hover:border-accent-line hover:shadow-lg`}
      >
        <span className="flex items-start justify-between gap-2">
          <span>
            <span className="block text-sm font-bold">{title}</span>
            <span className="block text-xs text-muted">{question}</span>
          </span>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted transition-colors group-hover:bg-primary group-hover:text-primary-fg">
            <Maximize2 aria-hidden className="size-4" />
            <span className="sr-only">Ampliar {title}</span>
          </span>
        </span>
        <span className="font-display text-5xl leading-none font-bold">{kpi}</span>
        {caption && <span className="text-xs text-muted">{caption}</span>}
        {mini && <span className="mt-auto block">{mini}</span>}
      </button>
      <dialog
        ref={ref}
        aria-label={title}
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
        className="zoom-dialog m-auto w-[min(1100px,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-2xl border border-line bg-surface p-0 text-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            <h2 className="font-display text-3xl leading-none font-bold tracking-wide">{title}</h2>
            <p className="text-sm text-muted">{question}</p>
          </div>
          <div className="flex items-center gap-2">
            {href && (
              <Link href={href} className="press inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:bg-surface-2">
                {hrefLabel ?? "Ir al módulo"} <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            )}
            <button type="button" onClick={close} className="press grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label="Cerrar">
              <X aria-hidden className="size-5" />
            </button>
          </div>
        </div>
        <div className="zoom-body overflow-y-auto px-6 py-5">{children}</div>
      </dialog>
    </>
  );
}
