/** Formatos para mostrar en pantalla, en español rioplatense. */

const numberFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

export function formatNumber(value: number | null | undefined, unit?: string | null): string {
  if (value == null) return "—";
  const n = numberFormat.format(value);
  if (!unit) return n;
  return unit === "%" ? `${n}%` : `${n} ${unit}`;
}

const dateFormat = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Cordoba" });

/** "13 feb" para un instante ISO o una fecha AAAA-MM-DD. */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00-03:00`) : new Date(value);
  return dateFormat.format(d).replace(".", "");
}
