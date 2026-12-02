import Link from "next/link";
import Image from "next/image";
import type { DataMode } from "@/lib/db";

const VERSION = "0.4";

/** Pie de página: marca, versión, entorno y accesos útiles. */
export function Footer({ mode, isAdmin }: { mode: DataMode; isAdmin: boolean }) {
  const env = mode === "real" ? "Producción" : mode === "mock" ? "Datos de ejemplo" : "Desarrollo local";
  return (
    <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 pb-2 text-xs text-muted">
      <div className="flex items-center gap-3">
        <Image src="/brand/dbp-logo-horizontal.svg" alt="Driven By People" width={110} height={28} className="h-6 w-auto dark:hidden" />
        <Image src="/brand/dbp-logo-horizontal-blanco.svg" alt="Driven By People" width={110} height={28} className="hidden h-6 w-auto dark:block" />
        <span>Manager v{VERSION} · el sistema operativo de la empresa</span>
      </div>
      <nav aria-label="Pie de página" className="flex flex-wrap items-center gap-4">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`size-2 rounded-full ${mode === "real" ? "bg-ok" : "bg-warn"}`} />
          {env}
        </span>
        <a href="/api/health" className="hover:text-foreground hover:underline">Estado</a>
        {isAdmin && (
          <>
            <Link href="/exportar" className="hover:text-foreground hover:underline">Respaldo</Link>
            <Link href="/config" className="hover:text-foreground hover:underline">Config</Link>
          </>
        )}
        <a href="https://drivenbypeople.io" target="_blank" rel="noreferrer noopener" className="hover:text-foreground hover:underline">drivenbypeople.io</a>
        <span>© {new Date().getFullYear()} Driven By People</span>
      </nav>
    </footer>
  );
}
