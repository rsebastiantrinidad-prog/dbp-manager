/**
 * Montos en enteros (centavos) con su moneda (spec técnico, sección 6).
 * La conversión usa la cotización de referencia que el admin carga en Config.
 */

export const CURRENCIES = ["ARS", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface Money {
  cents: number;
  currency: Currency;
}

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

/**
 * Convierte un monto escrito por una persona a centavos. Acepta formato
 * argentino ("1.234,56") y simple ("1234.56"). Devuelve null si no es válido.
 */
export function toCents(input: string | number): number | null {
  if (typeof input === "number") {
    return Number.isFinite(input) ? Math.round(input * 100) : null;
  }
  let s = input.trim().replace(/\s|\$/g, "");
  if (!s) return null;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) {
    // El último separador es el decimal.
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (hasComma) {
    s = s.replace(",", ".");
  } else if (hasDot && /^\-?\d{1,3}(\.\d{3})+$/.test(s)) {
    // "12.000.000": puntos de miles.
    s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/**
 * Pasa un monto a pesos. `rateUsdArs` son los pesos por dólar.
 * Devuelve null si hace falta la cotización y no está cargada.
 */
export function toArs(money: Money, rateUsdArs: number | null): number | null {
  if (money.currency === "ARS") return money.cents;
  if (rateUsdArs == null || !(rateUsdArs > 0)) return null;
  return Math.round(money.cents * rateUsdArs);
}

/** Convierte a la moneda de referencia (pesos o dólares). */
export function toReference(money: Money, reference: Currency, rateUsdArs: number | null): number | null {
  if (money.currency === reference) return money.cents;
  if (rateUsdArs == null || !(rateUsdArs > 0)) return null;
  return reference === "ARS" ? Math.round(money.cents * rateUsdArs) : Math.round(money.cents / rateUsdArs);
}

export function formatMoney(cents: number, currency: Currency, opts: { decimals?: boolean } = {}): string {
  const decimals = opts.decimals ?? cents % 100 !== 0;
  const amount = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(cents / 100);
  return currency === "USD" ? `US$ ${amount}` : `$ ${amount}`;
}
