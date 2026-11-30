import Link from "next/link";
import { X } from "lucide-react";

export function SidePanel({ title, closeHref, children }: { title: string; closeHref: string; children: React.ReactNode }) {
  return (
    <aside aria-label={title} className="animate-fade-in fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l border-line bg-surface shadow-2xl">
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="font-display truncate text-2xl font-bold tracking-wide">{title}</h2>
        <Link href={closeHref} className="press grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label="Cerrar">
          <X aria-hidden className="size-5" />
        </Link>
      </header>
      <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
    </aside>
  );
}
