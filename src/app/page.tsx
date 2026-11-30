import Link from "next/link";
import { connection } from "next/server";
import { Plus } from "lucide-react";
import { isoWeekNumber, quarterLabel, quarterOf, todayCordoba } from "@/lib/time";
import { expectedPace } from "@/lib/okr";
import { PageHeader, EmptyState } from "./_components/page-header";

export default async function DashPage() {
  await connection(); // "hoy" se calcula en cada pedido
  const today = todayCordoba();
  const quarter = quarterOf(today);
  const pace = Math.round(expectedPace(quarter, today));
  return (
    <>
      <PageHeader title="Dash general">
        <span className="rounded-full bg-surface-2 px-3 py-1 font-semibold text-foreground">{quarterLabel(quarter)}</span>
        <span>Semana {isoWeekNumber(today)}</span>
        <span aria-label={`Ritmo esperado del Q: ${pace}%`}>· Ritmo del Q {pace}%</span>
      </PageHeader>
      <EmptyState title={`Todavía no hay objetivos para el ${quarterLabel(quarter)}`}>
        <p className="text-muted">
          Cargá los objetivos del Q y sus Key Results para ver el avance contra el ritmo esperado.
        </p>
        <Link href="/config" className="press leaf inline-flex items-center gap-2 bg-primary px-4 py-2 font-semibold text-primary-fg">
          <Plus aria-hidden className="size-4" />
          Cargar el primer objetivo
        </Link>
      </EmptyState>
    </>
  );
}
