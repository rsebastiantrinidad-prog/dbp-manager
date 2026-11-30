/**
 * CSV para respaldo y exportación (spec técnico 13). Separador ",", BOM para
 * que Excel lea bien los acentos y protección contra fórmulas: una celda que
 * empieza con = + - @ (o tab) se abre en Excel como texto, no como fórmula.
 */

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "string" ? value : typeof value === "object" ? JSON.stringify(value) : String(value);
  if (typeof value === "string" && FORMULA_START.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(","))];
  return "﻿" + lines.join("\r\n") + "\r\n";
}
