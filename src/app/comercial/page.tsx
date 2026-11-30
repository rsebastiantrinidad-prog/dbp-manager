import type { Metadata } from "next";
import { PageHeader, EmptyState } from "../_components/page-header";

export const metadata: Metadata = { title: "Comercial" };

export default function ComercialPage() {
  return (
    <>
      <PageHeader title="Comercial" />
      <EmptyState title="Todavía no hay leads">
        <p className="text-muted">El módulo Comercial (leads, interacciones, embudo y planificación) se construye en el paso 6 del MVP-1.</p>
      </EmptyState>
    </>
  );
}
