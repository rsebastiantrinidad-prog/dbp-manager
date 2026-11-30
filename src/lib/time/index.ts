/**
 * Día, semana y Q en hora de Córdoba (spec técnico, sección 3: zona horaria).
 * La base guarda instantes en UTC; las fechas de calendario van como
 * "AAAA-MM-DD" en hora de Córdoba. Funciones puras: "ahora" entra por parámetro.
 */

export const TIME_ZONE = "America/Argentina/Cordoba";

/** Fecha de calendario "AAAA-MM-DD". */
export type IsoDate = string;
/** Q calendario, por ejemplo "2027-Q1". */
export type Quarter = `${number}-Q${1 | 2 | 3 | 4}`;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const QUARTER_RE = /^(\d{4})-Q([1-4])$/;
const DAY_MS = 86_400_000;

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Día de hoy en Córdoba para el instante dado. */
export function todayCordoba(now: Date = new Date()): IsoDate {
  return dateFormatter.format(now);
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== "string") return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function parts(date: IsoDate): [number, number, number] {
  const m = DATE_RE.exec(date);
  if (!m || !isIsoDate(date)) throw new Error(`Fecha inválida: ${date}`);
  return [+m[1], +m[2], +m[3]];
}

/** Medianoche UTC del día (solo para aritmética de días, sin zona). */
function toUtcMs(date: IsoDate): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Días de `from` a `to` (positivo si `to` es posterior). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

export function isQuarter(value: unknown): value is Quarter {
  return typeof value === "string" && QUARTER_RE.test(value);
}

export function quarterOf(date: IsoDate): Quarter {
  const [y, m] = parts(date);
  return `${y}-Q${Math.floor((m - 1) / 3) + 1}` as Quarter;
}

/** Primer y último día (inclusive) del Q. */
export function quarterBounds(quarter: Quarter): { start: IsoDate; end: IsoDate } {
  const m = QUARTER_RE.exec(quarter);
  if (!m) throw new Error(`Q inválido: ${quarter}`);
  const year = +m[1];
  const q = +m[2];
  const startMs = Date.UTC(year, (q - 1) * 3, 1);
  const endMs = Date.UTC(year, q * 3, 1) - DAY_MS;
  return { start: fromUtcMs(startMs), end: fromUtcMs(endMs) };
}

export function shiftQuarter(quarter: Quarter, delta: number): Quarter {
  const m = QUARTER_RE.exec(quarter);
  if (!m) throw new Error(`Q inválido: ${quarter}`);
  const index = +m[1] * 4 + (+m[2] - 1) + delta;
  return `${Math.floor(index / 4)}-Q${(index % 4) + 1}` as Quarter;
}

/** Lunes de la semana del día dado. */
export function weekStart(date: IsoDate): IsoDate {
  const ms = toUtcMs(date);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // 0 = lunes
  return fromUtcMs(ms - dow * DAY_MS);
}

/** Número de semana ISO 8601 (la "Semana 49" del encabezado). */
export function isoWeekNumber(date: IsoDate): number {
  const ms = toUtcMs(date);
  const dow = (new Date(ms).getUTCDay() + 6) % 7;
  const thursday = ms + (3 - dow) * DAY_MS;
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / DAY_MS / 7) + 1;
}

export function quarterLabel(quarter: Quarter): string {
  const [year, q] = quarter.split("-");
  return `${q} ${year}`;
}
