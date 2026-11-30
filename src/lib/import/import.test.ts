import { describe, expect, it } from "vitest";
import { parseCsv, parseCsvRecords } from "./csv";
import { buildImportPlan, diffLead, mapScrappyRows, matchExisting, resolveIndustry, slugKey, type ExistingLead } from "./scrappy";

// CSV INVENTADO con el formato del export de "Mis prospectos" de Scrappy.
const HEADER =
  "id,name,query_category,detected_category,address,phone,raw_website,website_type,rating,reviews_count,price_level,is_claimed,latitude,longitude,maps_url,lead_score,scraped_at,list_name,status,status_label,priority,tags,next_contact,note,note_at,mails,otros_contactos";
const row = (o: Record<string, string>) => {
  const cols = HEADER.split(",");
  return cols.map((c) => {
    const v = o[c] ?? "";
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  }).join(",");
};
const csv = (...rows: Record<string, string>[]) => "﻿" + [HEADER, ...rows.map(row)].join("\r\n") + "\r\n";

const TODAY = "2026-12-02";

describe("parseCsv", () => {
  it("lee comillas, comas y saltos de línea dentro de campos, y el BOM", () => {
    const t = parseCsv('﻿a,b\r\n"uno, dos","dice ""hola""\nchau"\r\n');
    expect(t.headers).toEqual(["a", "b"]);
    expect(t.rows).toEqual([{ a: "uno, dos", b: 'dice "hola"\nchau' }]);
  });
  it("detecta el punto y coma de Excel en español", () => {
    expect(parseCsvRecords("a;b\n1;2,5\n")).toEqual([["a", "b"], ["1", "2,5"]]);
  });
  it("ignora filas vacías", () => {
    expect(parseCsv("a\n\n1\n\n").rows).toEqual([{ a: "1" }]);
  });
});

describe("mapScrappyRows", () => {
  const base = { id: "abc", name: "Ferretería Inventada", phone: "351 555-0000", detected_category: "Ferretería", list_name: "Córdoba centro", lead_score: "82", rating: "4.5", reviews_count: "120", maps_url: "https://maps.google.com/?cid=1" };
  it("traduce los datos según el funcional", () => {
    const { leads } = mapScrappyRows(parseCsv(csv({ ...base, status: "contactado", status_label: "Contactado", priority: "alta", tags: "urgente, sin web", next_contact: "2026-12-10", note: "Pidió precio", note_at: "2026-11-20T10:00:00", mails: "a@x.com, b@x.com", otros_contactos: "IG @ferre" })).rows, TODAY);
    expect(leads[0]).toMatchObject({
      external_id: "scrappy:abc",
      company: "Ferretería Inventada",
      email: "a@x.com",
      industry_label: "Ferretería",
      origin_detail: "Córdoba centro",
      stage_key: "contactado",
      status: "active",
      priority: "high",
      tags: ["urgente", "sin web"],
      next_action_date: "2026-12-10",
      scrappy_score: 82,
      scrappy_rating: 4.5,
      scrappy_reviews: 120,
    });
    expect(leads[0].notes).toBe("Nota de Scrappy (2026-11-20): Pidió precio\nOtros mails: b@x.com\nOtros contactos: IG @ferre");
  });
  it.each([
    ["pendiente", "Pendiente", "prospecto", "active"],
    ["propuesta", "Propuesta enviada", "propuesta", "active"],
    ["cerrado", "Cerrado", "ganado", "won"],
    ["rechazado", "Rechazado", "perdido", "lost"],
    ["freezado", "Freezado", "prospecto", "paused"],
  ])("columna %s → etapa %s", (status, label, stage, st) => {
    const { leads } = mapScrappyRows([{ ...base, status, status_label: label }], TODAY);
    expect([leads[0].stage_key, leads[0].status]).toEqual([stage, st]);
  });
  it("freezado: retoma en la fecha de recontacto o en 30 días", () => {
    expect(mapScrappyRows([{ ...base, status: "freezado", next_contact: "2027-01-15" }], TODAY).leads[0]).toMatchObject({ paused_until: "2027-01-15", next_action_date: null });
    expect(mapScrappyRows([{ ...base, status: "freezado", next_contact: "2026-11-01" }], TODAY).leads[0].paused_until).toBe("2027-01-01");
  });
  it("rechazado deja motivo", () => {
    expect(mapScrappyRows([{ ...base, status: "rechazado" }], TODAY).leads[0].lost_reason).toBe("Rechazado en Scrappy");
  });
  it("una columna propia desconocida entra como Prospecto con aviso", () => {
    const r = mapScrappyRows([{ ...base, status: "c7", status_label: "Visitar" }], TODAY);
    expect(r.leads[0].stage_key).toBe("prospecto");
    expect(r.warnings[0]).toContain("Visitar");
  });
  it("omite filas sin id o nombre y repetidas", () => {
    const r = mapScrappyRows([{ ...base }, { ...base }, { id: "", name: "X" }], TODAY);
    expect(r.leads).toHaveLength(1);
    expect(r.skipped.map((s) => s.reason)).toEqual(["Repetido en el archivo", "Falta el id o el nombre"]);
  });
  it("no acepta enlaces que no sean https", () => {
    expect(mapScrappyRows([{ ...base, maps_url: "javascript:alert(1)" }], TODAY).leads[0].maps_url).toBeNull();
  });
});

const existing = (o: Partial<ExistingLead>): ExistingLead => ({
  id: "L1",
  external_id: null,
  company: null,
  phone: null,
  email: null,
  address: null,
  maps_url: null,
  scrappy_score: null,
  scrappy_rating: null,
  scrappy_reviews: null,
  ...o,
});

describe("coincidencias y cambios", () => {
  const lead = mapScrappyRows([{ id: "abc", name: "Ferretería Inventada", phone: "351 555-0000", lead_score: "90" }], TODAY).leads[0];
  it("reconoce por id de Scrappy", () => {
    expect(matchExisting(lead, [existing({ id: "X", external_id: "scrappy:abc" })])?.id).toBe("X");
  });
  it("si falta, por empresa y teléfono (sin tildes ni formato)", () => {
    expect(matchExisting(lead, [existing({ id: "Y", company: "ferreteria inventada", phone: "3515550000" })])?.id).toBe("Y");
    expect(matchExisting(lead, [existing({ id: "Z", company: "ferreteria inventada", phone: "111" })])).toBeNull();
  });
  it("solo cambia datos de Scrappy y no pisa contactos cargados", () => {
    const diff = diffLead(existing({ external_id: "scrappy:abc", phone: "otro", scrappy_score: 80 }), lead);
    expect(diff).toEqual([{ field: "scrappy_score", from: 80, to: 90 }]);
  });
});

describe("rubros", () => {
  it("usa el del catálogo o propone uno nuevo", () => {
    const cat = [{ key: "agro", label: "Agro" }];
    expect(resolveIndustry("agro", cat)).toEqual({ key: "agro", isNew: false });
    expect(resolveIndustry("Ferretería y pinturería", cat)).toEqual({ key: "ferreteria_y_pintureria", isNew: true });
    expect(slugKey("¡¡")).toBe("otro");
  });
});

describe("buildImportPlan", () => {
  it("separa altas, actualizaciones y omitidos", () => {
    const text = csv(
      { id: "nuevo", name: "Nuevo SA", detected_category: "Ferretería" },
      { id: "viejo", name: "Viejo SA", lead_score: "50" },
      { id: "igual", name: "Igual SA" },
    );
    const plan = buildImportPlan(text, [existing({ id: "V", external_id: "scrappy:viejo", scrappy_score: 40 }), existing({ id: "I", external_id: "scrappy:igual" })], [], TODAY);
    expect(plan.create.map((c) => [c.company, c.industry_key])).toEqual([["Nuevo SA", "ferreteria"]]);
    expect(plan.update).toEqual([{ id: "V", name: "Viejo SA", changes: [{ field: "scrappy_score", from: 40, to: 50 }] }]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(["Ya existe, sin cambios"]);
    expect(plan.newIndustries).toEqual([{ key: "ferreteria", label: "Ferretería" }]);
  });
  it("avisa si el archivo no es un export de Scrappy", () => {
    expect(buildImportPlan("nombre,telefono\nA,1\n", [], [], TODAY).missingColumns).toEqual(["id", "name"]);
  });
});
