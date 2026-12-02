"use client";

import { useEffect, useRef } from "react";

/**
 * Un solo tooltip para todos los gráficos. Cualquier marca con `data-tip`
 * ("valor|etiqueta" por línea, separadas con "\n") lo muestra al pasar el
 * puntero o al recibir el foco. El texto se inserta con textContent: los
 * nombres vienen de datos y nunca se interpretan como HTML.
 */
export function ChartTooltip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current!;
    const show = (target: Element, x: number, y: number) => {
      const raw = target.getAttribute("data-tip");
      if (!raw) return;
      tip.replaceChildren();
      raw.split("\n").forEach((line, i) => {
        const [value, label] = line.split("|");
        const row = document.createElement("div");
        row.className = i === 0 ? "font-semibold" : "";
        const v = document.createElement("span");
        v.textContent = value;
        v.className = "font-bold";
        row.appendChild(v);
        if (label) {
          const l = document.createElement("span");
          l.textContent = ` ${label}`;
          l.className = "opacity-75";
          row.appendChild(l);
        }
        tip.appendChild(row);
      });
      tip.style.display = "block";
      const w = tip.offsetWidth;
      const left = Math.min(window.innerWidth - w - 8, x + 14);
      tip.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, y - tip.offsetHeight - 12)}px)`;
    };
    const hide = () => {
      tip.style.display = "none";
    };
    const onMove = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest?.("[data-tip]");
      if (t) show(t, e.clientX, e.clientY);
      else hide();
    };
    const onFocus = (e: FocusEvent) => {
      const t = (e.target as Element | null)?.closest?.("[data-tip]");
      if (!t) return hide();
      const r = t.getBoundingClientRect();
      show(t, r.left + r.width / 2, r.top);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);
  return (
    <div
      ref={ref}
      role="tooltip"
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-50 hidden max-w-64 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-foreground shadow-lg"
    />
  );
}
