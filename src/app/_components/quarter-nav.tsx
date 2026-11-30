import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { quarterLabel, shiftQuarter, type Quarter } from "@/lib/time";

/** Selector de Q: el actual por defecto, con anterior y siguiente (?q=AAAA-Qn). */
export function QuarterNav({ quarter, current, path }: { quarter: Quarter; current: Quarter; path: string }) {
  const link = (q: Quarter) => (q === current ? path : `${path}?q=${q}`);
  const btn = "press grid size-8 place-items-center rounded-full border border-line bg-surface hover:bg-surface-2";
  return (
    <nav aria-label="Elegir Q" className="flex items-center gap-1">
      <Link href={link(shiftQuarter(quarter, -1))} className={btn} aria-label={`Ver ${quarterLabel(shiftQuarter(quarter, -1))}`}>
        <ChevronLeft aria-hidden className="size-4" />
      </Link>
      <span className="min-w-20 rounded-full bg-surface-2 px-3 py-1 text-center font-semibold text-foreground">
        {quarterLabel(quarter)}
      </span>
      <Link href={link(shiftQuarter(quarter, 1))} className={btn} aria-label={`Ver ${quarterLabel(shiftQuarter(quarter, 1))}`}>
        <ChevronRight aria-hidden className="size-4" />
      </Link>
      {quarter !== current && (
        <Link href={path} className="ml-1 text-xs font-semibold text-accent-strong underline-offset-2 hover:underline">
          Volver al Q actual
        </Link>
      )}
    </nav>
  );
}

/** Q pedido en la URL, o el actual si no viene o no es válido. */
export function resolveQuarter(value: string | string[] | undefined, current: Quarter): Quarter {
  return typeof value === "string" && /^\d{4}-Q[1-4]$/.test(value) ? (value as Quarter) : current;
}
