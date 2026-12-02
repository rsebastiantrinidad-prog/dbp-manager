"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/auth/session";
import { THEME_COOKIE, isTheme } from "@/lib/theme";

/** Cambia el tema de este navegador: sistema, claro u oscuro. */
export async function setThemeAction(fd: FormData): Promise<void> {
  await requireUserId();
  const theme = fd.get("theme");
  if (!isTheme(theme)) return;
  (await cookies()).set(THEME_COOKIE, theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: true, httpOnly: true });
  revalidatePath("/", "layout");
}
