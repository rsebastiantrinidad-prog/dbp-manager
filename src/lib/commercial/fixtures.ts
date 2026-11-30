/** Datos inventados para las pruebas de Comercial. */
import type { LeadSummary, Stage } from ".";

export const STAGES: Stage[] = [
  { key: "prospecto", label: "Prospecto", sort: 1, probability: 5, is_terminal: 0 },
  { key: "contactado", label: "Contactado", sort: 2, probability: 10, is_terminal: 0 },
  { key: "reunion", label: "Reunión", sort: 3, probability: 25, is_terminal: 0 },
  { key: "propuesta", label: "Propuesta enviada", sort: 4, probability: 40, is_terminal: 0 },
  { key: "negociacion", label: "Negociación", sort: 5, probability: 70, is_terminal: 0 },
  { key: "ganado", label: "Ganado", sort: 6, probability: 100, is_terminal: 1 },
  { key: "perdido", label: "Perdido", sort: 7, probability: 0, is_terminal: 1 },
];

let n = 0;
export function lead(over: Partial<LeadSummary> = {}): LeadSummary {
  n++;
  return {
    id: `L${n}`,
    company: `Empresa ${n}`,
    contact_name: null,
    stage_key: "prospecto",
    status: "active",
    origin_key: "referido",
    industry_key: null,
    value_amount: null,
    value_currency: null,
    probability: null,
    next_action_date: null,
    next_action_text: null,
    paused_until: null,
    last_interaction_at: null,
    created_at: "2026-11-25T15:00:00Z",
    priority: null,
    ...over,
  };
}
