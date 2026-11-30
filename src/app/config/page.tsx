import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { PageHeader, EmptyState } from "../_components/page-header";

export const metadata: Metadata = { title: "Config" };

export default async function ConfigPage() {
  const session = await getSession();
  if (session.status !== "ok" || session.user.role !== "admin") {
    return <EmptyState title="Solo el administrador puede ver Config" />;
  }
  return (
    <>
      <PageHeader title="Config" />
      <EmptyState title="Objetivos, catálogos y ajustes">
        <p className="text-muted">La carga de objetivos y Key Results llega en el paso 5 del MVP-1.</p>
      </EmptyState>
    </>
  );
}
