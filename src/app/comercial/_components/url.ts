/** Arma enlaces de /comercial conservando los parámetros actuales. */
export type Params = Record<string, string | string[] | undefined>;

export function hrefWith(params: Params, changes: Params, base = "/comercial"): string {
  const merged: Params = { ...params, ...changes };
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value == null || value === "") continue;
    for (const v of Array.isArray(value) ? value : [value]) qs.append(key, v);
  }
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

export const asList = (v: string | string[] | undefined) => (v == null ? [] : Array.isArray(v) ? v : [v]);
