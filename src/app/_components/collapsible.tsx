"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Sección plegable con animación de altura y memoria por navegador
 * (localStorage). El estado inicial es el por defecto, así servidor y
 * cliente coinciden; lo recordado se aplica después de montar.
 */
export function Collapsible({ id, title, summary, defaultOpen = true, actions, children }: { id: string; title: string; summary?: ReactNode; defaultOpen?: boolean; actions?: ReactNode; children: ReactNode }) {
  const key = `dbp:seccion:${id}`;
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    const saved = window.localStorage.getItem(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- estado recordado del navegador, solo al montar
    if (saved != null) setOpen(saved === "1");
  }, [key]);
  const toggle = () => {
    setOpen((o) => {
      window.localStorage.setItem(key, o ? "0" : "1");
      return !o;
    });
  };
  const panel = `sec-${id}`;
  return (
    <section className="mb-6" aria-labelledby={`${panel}-t`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panel} className="group flex items-center gap-2 text-left">
          <span className="grid size-7 place-items-center rounded-lg bg-surface-2 transition-colors group-hover:bg-accent-soft">
            <ChevronDown aria-hidden className={`size-4 transition-transform duration-300 ${open ? "" : "-rotate-90"}`} />
          </span>
          <h2 id={`${panel}-t`} className="font-display text-2xl leading-none font-bold tracking-wide">
            {title}
          </h2>
          {!open && summary && <span className="text-sm text-muted">· {summary}</span>}
        </button>
        {open && actions}
      </div>
      <div id={panel} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-float)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!open}>
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </section>
  );
}
