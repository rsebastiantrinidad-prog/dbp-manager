import type { Metadata } from "next";
import { Download } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { PageHeader, EmptyState } from "../_components/page-header";

export const metadata: Metadata = { title: "Exportar" };

const FILES = [
  { kind: "leads", label: "Leads", detail: "Todos los leads con sus datos, en CSV." },
  { kind: "interacciones", label: "Interacciones", detail: "Historial de contactos de cada lead, en CSV." },
  { kind: "dash", label: "Datos del Dash", detail: "Objetivos, Key Results, actualizaciones, notas, ajustes e historial de etapas, en JSON." },
];

export default async function ExportarPage() {
  const session = await getSession();
  if (session.status !== "ok" || session.user.role !== "admin") return <EmptyState title="Solo el administrador puede exportar" />;
  return (
    <>
      <PageHeader title="Exportar" />
      <p className="mb-6 max-w-2xl text-sm text-muted">
        Los archivos tienen datos personales de los leads (Ley 25.326). Guardalos en un lugar privado y no los subas al repositorio.
      </p>
      <ul className="grid gap-4 md:grid-cols-3">
        {FILES.map((f) => (
          <li key={f.kind} className="card leaf flex flex-col gap-3 p-5">
            <h2 className="font-display text-2xl font-bold tracking-wide">{f.label}</h2>
            <p className="flex-1 text-sm text-muted">{f.detail}</p>
            <a href={`/api/exportar/${f.kind}`} download className="press leaf inline-flex items-center gap-2 self-start bg-primary px-4 py-2 font-semibold text-primary-fg">
              <Download aria-hidden className="size-4" /> Descargar
            </a>
          </li>
        ))}
      </ul>
      <section className="card mt-6 p-5 text-sm">
        <h2 className="font-display mb-2 text-2xl font-bold tracking-wide">Respaldo completo de la base</h2>
        <p className="text-muted">
          Antes de cada migración se hace una copia SQL completa desde la PC (fuera del repo):
        </p>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-tint p-3 text-xs">npx wrangler d1 export manager-db --remote --output ../respaldos/manager-AAAA-MM-DD.sql</pre>
        <p className="mt-2 text-muted">Cloudflare además guarda 7 días de historial de la base (Time Travel) como red extra.</p>
      </section>
    </>
  );
}
