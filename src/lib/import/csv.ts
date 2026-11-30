/**
 * Lectura de CSV (RFC 4180): comillas, comillas dobles escapadas, saltos de
 * línea dentro de campos, BOM de Excel y separador "," o ";" (Excel en
 * español usa ";"). Pura y sin dependencias.
 */

export interface CsvTable {
  headers: string[];
  rows: Record<string, string>[];
}

function detectDelimiter(firstLine: string): "," | ";" {
  let commas = 0;
  let semis = 0;
  let quoted = false;
  for (const ch of firstLine) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === ",") commas++;
    else if (!quoted && ch === ";") semis++;
  }
  return semis > commas ? ";" : ",";
}

export function parseCsvRecords(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const delimiter = detectDelimiter(src.split(/\r?\n/, 1)[0] ?? "");
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || record.length) {
    record.push(field);
    records.push(record);
  }
  // Fuera las filas vacías (por ejemplo, la línea final).
  return records.filter((r) => r.some((v) => v.trim() !== ""));
}

export function parseCsv(text: string): CsvTable {
  const [head, ...body] = parseCsvRecords(text);
  if (!head) return { headers: [], rows: [] };
  const headers = head.map((h) => h.trim());
  const rows = body.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows };
}
