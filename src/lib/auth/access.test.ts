import { beforeEach, describe, expect, it } from "vitest";
import { resetAccessKeyCache, verifyAccessJwt } from "./access";

const TEAM = "equipo.cloudflareaccess.com";
const AUD = "aud-del-manager";
const NOW = Date.parse("2026-11-30T15:00:00Z");

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (obj: unknown) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

async function setup() {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };
  const fetchImpl = (async () => new Response(JSON.stringify({ keys: [jwk] }))) as unknown as typeof fetch;
  const sign = async (payload: Record<string, unknown>, header: Record<string, unknown> = { alg: "RS256", kid: "k1" }) => {
    const data = `${enc(header)}.${enc(payload)}`;
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(data));
    return `${data}.${b64url(new Uint8Array(sig))}`;
  };
  return { fetchImpl, sign };
}

const base = { aud: [AUD], iss: `https://${TEAM}`, exp: NOW / 1000 + 600, email: " Dueño@Ejemplo.com " };

describe("verifyAccessJwt", () => {
  beforeEach(() => resetAccessKeyCache());

  it("acepta un token válido y normaliza el mail", async () => {
    const { fetchImpl, sign } = await setup();
    const token = await sign(base);
    expect(await verifyAccessJwt(token, { teamDomain: TEAM, aud: AUD }, { fetchImpl, now: NOW })).toBe("dueño@ejemplo.com");
  });

  it.each([
    ["otra audiencia", { ...base, aud: ["otra"] }],
    ["otro emisor", { ...base, iss: "https://otro.cloudflareaccess.com" }],
    ["vencido", { ...base, exp: NOW / 1000 - 1 }],
    ["sin mail", { ...base, email: undefined }],
  ])("rechaza un token %s", async (_name, payload) => {
    const { fetchImpl, sign } = await setup();
    const token = await sign(payload);
    expect(await verifyAccessJwt(token, { teamDomain: TEAM, aud: AUD }, { fetchImpl, now: NOW })).toBeNull();
  });

  it("rechaza una firma alterada", async () => {
    const { fetchImpl, sign } = await setup();
    const [h, , s] = (await sign(base)).split(".");
    const forged = `${h}.${enc({ ...base, email: "intruso@ejemplo.com" })}.${s}`;
    expect(await verifyAccessJwt(forged, { teamDomain: TEAM, aud: AUD }, { fetchImpl, now: NOW })).toBeNull();
  });

  it("rechaza otro algoritmo y basura", async () => {
    const { fetchImpl, sign } = await setup();
    const token = await sign(base, { alg: "HS256", kid: "k1" });
    expect(await verifyAccessJwt(token, { teamDomain: TEAM, aud: AUD }, { fetchImpl, now: NOW })).toBeNull();
    expect(await verifyAccessJwt("no.es.jwt", { teamDomain: TEAM, aud: AUD }, { fetchImpl, now: NOW })).toBeNull();
  });
});
