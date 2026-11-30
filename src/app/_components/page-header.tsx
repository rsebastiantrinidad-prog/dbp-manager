import type { ReactNode } from "react";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-6">
      <h1 className="font-display text-4xl leading-none font-bold tracking-wide">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2 text-sm text-muted">{children}</div>}
    </header>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="card leaf animate-fade-up flex flex-col items-start gap-3 p-8">
      <h2 className="font-display text-2xl font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}
