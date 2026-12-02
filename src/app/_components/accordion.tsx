"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Fila de acordeón dentro de una tarjeta: ícono, título, contador y flecha.
 * Plegadas, las filas forman una lista prolija; desplegada, el contenido se
 * abre debajo con animación de altura. Recuerda el estado por navegador.
 */
export function AccordionItem({
  id,
  icon,
  title,
  count,
  tone = "neutral",
  defaultOpen = true,
  children,
}: {
  id: string;
  /** Ícono ya dibujado (desde el servidor no se pueden pasar componentes). */
  icon: ReactNode;
  title: string;
  count?: number | string;
  tone?: "neutral" | "act" | "watch";
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const key = `dbp:seccion:${id}`;
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    const saved = window.localStorage.getItem(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- estado recordado del navegador, solo al montar
    if (saved != null) setOpen(saved === "1");
  }, [key]);
  const toggle = () =>
    setOpen((o) => {
      window.localStorage.setItem(key, o ? "0" : "1");
      return !o;
    });
  const badge = { neutral: "bg-surface-2 text-muted", act: "bg-bad-soft text-bad", watch: "bg-warn-bg text-warn" }[tone];
  const panel = `acc-${id}`;
  return (
    <div id={id} className="scroll-mt-6">
      <h2>
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panel} className="group flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-tint">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-ink">
            {icon}
          </span>
          <span className="font-display flex-1 text-xl leading-none font-bold tracking-wide">{title}</span>
          {count != null && <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${badge}`}>{count}</span>}
          <ChevronDown aria-hidden className={`size-4 shrink-0 text-muted transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
      </h2>
      <div id={panel} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-float)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!open}>
        <div className="min-h-0 overflow-hidden">
          <div className="px-5 pt-1 pb-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
