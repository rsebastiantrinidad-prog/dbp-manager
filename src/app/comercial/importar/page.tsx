import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getLeadCatalogs } from "@/lib/db/leads";
import { listImportBatches } from "@/lib/db/import";
import { formatShortDate } from "@/lib/format";
import { PageHeader, EmptyState } from "../../_components/page-header";
import { Importer } from "./importer";

export const metadata: Metadata = { title: "Importar de Scrappy" };

export default async function ImportarPage() {
  const session = await getSession();
  if (session.status !== "ok" || session.user.role !== "admin") {
    return <EmptyState title="Solo el administrador puede importar" />;
  }
  const [catalogs, batches] = await Promise.all([getLeadCatalogs(), listImportBatches()]);
  const stageLabels = Object.fromEntries(catalogs.stages.map((s) => [s.key, s.label]));
  return (
    <>
      <Link href="/comercial?tab=leads" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-accent-strong">
        <ChevronLeft aria-hidden className="size-4" /> Comercial
      </Link>
      <PageHeader title="Importar de Scrappy" />
      <Importer stageLabels={stageLabels} />
      {batches.length > 0 && (
        <section className="card mt-6 p-5">
          <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">Importaciones anteriores</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {batches.map((b) => (
              <li key={b.id}>
                {formatShortDate(b.at)} · {b.filename ?? "sin nombre"} · {b.created} nuevos, {b.updated} actualizados, {b.skipped} omitidos
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
