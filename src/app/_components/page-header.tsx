import type { ReactNode } from "react";
import { Driver, type DriverName } from "./driver";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-6">
      <h1 className="font-display text-4xl leading-none font-bold tracking-wide">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2 text-sm text-muted">{children}</div>}
    </header>
  );
}

/** Estado vacío: qué pasa y cuál es el próximo paso, con un Driver opcional. */
export function EmptyState({ title, children, driver }: { title: string; children?: ReactNode; driver?: DriverName }) {
  return (
    <section className="card animate-fade-up flex flex-col items-start gap-6 overflow-hidden p-8 sm:flex-row sm:items-center">
      <div className="flex flex-1 flex-col items-start gap-3">
        <h2 className="font-display text-3xl font-bold tracking-wide">{title}</h2>
        {children}
      </div>
      {driver && <Driver name={driver} size={280} className="-my-4 w-56 shrink-0 self-center sm:w-64" />}
    </section>
  );
}
