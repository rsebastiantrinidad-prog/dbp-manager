import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { verifyAccessJwt } from "./access";
import { getDataMode, getDb, getEnv, nowIso } from "@/lib/db";

/**
 * Sesión del pedido (spec técnico, sección 10). La identidad la da Cloudflare
 * Access; la app decide quién entra con la tabla `users`.
 */

export interface User {
  id: string;
  email: string | null;
  name: string | null;
  role: "admin" | "member";
  last_seen_at: string | null;
  disabled_at: string | null;
}

export type Session = { status: "ok"; user: User & { email: string } } | { status: "no-access"; email: string | null };

/** Mail de quien hace el pedido, verificado con el token de Access. */
async function identityEmail(): Promise<string | null> {
  const env = await getEnv();
  // Usuario simulado: solo en desarrollo local y nunca con la base real.
  if ((await getDataMode()) !== "real" && env.DEV_USER_EMAIL) return env.DEV_USER_EMAIL.trim().toLowerCase();
  const token = (await headers()).get("cf-access-jwt-assertion");
  const teamDomain = String(env.ACCESS_TEAM_DOMAIN ?? "");
  const aud = String(env.ACCESS_AUD ?? "");
  if (!token || !teamDomain || !aud) return null;
  return verifyAccessJwt(token, { teamDomain, aud });
}

/**
 * Una vez por pedido. La primera identidad que llega cuando el dueño todavía
 * no tiene mail lo reclama y queda como admin: en ese momento Access está
 * limitado a la cuenta, así que nadie más puede llegar.
 */
export const getSession = cache(async (): Promise<Session> => {
  // Siempre por pedido: nunca se resuelve la sesión al compilar.
  await connection();
  const email = await identityEmail();
  if (!email) return { status: "no-access", email: null };
  const db = await getDb();
  const now = nowIso();
  const columns = "id, email, name, role, last_seen_at, disabled_at";

  let user = await db.prepare(`SELECT ${columns} FROM users WHERE email = ?`).bind(email).first<User>();
  if (!user) {
    const claimed = await db
      .prepare("UPDATE users SET email = ?, updated_at = ?, updated_by = 'owner' WHERE id = 'owner' AND email IS NULL")
      .bind(email, now)
      .run();
    if (claimed.meta.changes) user = await db.prepare(`SELECT ${columns} FROM users WHERE id = 'owner'`).first<User>();
  }
  if (!user || user.disabled_at) return { status: "no-access", email };

  // Última vez que entró: como mucho una escritura cada 10 minutos.
  if (!user.last_seen_at || Date.parse(now) - Date.parse(user.last_seen_at) > 10 * 60_000) {
    await db.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(now, user.id).run();
  }
  return { status: "ok", user: { ...user, email } };
});

/** Id del usuario actual; corta el pedido si no tiene acceso. */
export async function requireUserId(): Promise<string> {
  const s = await getSession();
  if (s.status !== "ok") throw new Error("Sin acceso");
  return s.user.id;
}

/** Corta el pedido si el usuario no es admin. */
export async function requireAdmin(): Promise<User> {
  const s = await getSession();
  if (s.status !== "ok" || s.user.role !== "admin") throw new Error("Solo el administrador");
  return s.user;
}
