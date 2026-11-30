import { describe, expect, it } from "vitest";
import { parseSettings } from ".";

const ok = {
  reference_rate_usd_ars: "1.180,50",
  weekly_worked_leads_goal: "10",
  lead_stalled_days: "14",
  kr_stale_days: "7",
  yesno_warning_days: "14",
  threshold_yellow: "10",
  threshold_red: "25",
};

describe("parseSettings", () => {
  it("acepta ajustes válidos", () => {
    expect(parseSettings(ok)).toEqual({
      ok: true,
      value: {
        reference_rate_usd_ars: 1180.5,
        weekly_worked_leads_goal: 10,
        lead_stalled_days: 14,
        kr_stale_days: 7,
        yesno_warning_days: 14,
        traffic_light_thresholds: { yellow: 10, red: 25 },
      },
    });
  });
  it("la cotización puede quedar vacía", () => {
    expect(parseSettings({ ...ok, reference_rate_usd_ars: "" })).toMatchObject({ ok: true, value: { reference_rate_usd_ars: null } });
  });
  it("rechaza umbrales cruzados y valores fuera de rango", () => {
    const r = parseSettings({ ...ok, threshold_red: "5", lead_stalled_days: "0", reference_rate_usd_ars: "-3" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["lead_stalled_days", "reference_rate_usd_ars", "threshold_red"]);
  });
});
