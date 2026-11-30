import { describe, expect, it } from "vitest";
import { ulid } from ".";

describe("ulid", () => {
  it("tiene 26 caracteres de Crockford", () => {
    expect(ulid()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });
  it("se ordena por tiempo", () => {
    expect(ulid(1000) < ulid(2000)).toBe(true);
  });
});
