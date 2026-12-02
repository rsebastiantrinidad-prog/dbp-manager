import type { Metadata } from "next";
import { cookies } from "next/headers";
import { THEME_COOKIE, isTheme } from "@/lib/theme";
import "@fontsource-variable/quicksand";
import "@fontsource-variable/smooch-sans";
import "./globals.css";
import { getSession } from "@/lib/auth/session";
import { getDataMode } from "@/lib/db";
import { Sidebar } from "./_components/sidebar";
import { NoAccess } from "./_components/no-access";
import { DataModeBanner } from "./_components/data-mode-banner";
import { Footer } from "./_components/footer";
import { ChartTooltip } from "./_components/chart-tooltip";

export const metadata: Metadata = {
  title: { default: "Manager · Driven By People", template: "%s · Manager" },
  description: "Sistema operativo de Driven By People: objetivos por Q y verticales.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [session, mode, jar] = await Promise.all([getSession(), getDataMode(), cookies()]);
  const saved = jar.get(THEME_COOKIE)?.value;
  const theme = isTheme(saved) ? saved : "system";
  return (
    <html lang="es-AR" className="h-full antialiased" data-theme={theme === "system" ? undefined : theme}>
      <body className="min-h-full">
        <DataModeBanner mode={mode} />
        {session.status === "ok" ? (
          <div className="flex min-h-dvh flex-col md:flex-row">
            <Sidebar isAdmin={session.user.role === "admin"} theme={theme} />
            <div className="flex min-w-0 flex-1 flex-col px-4 py-6 md:px-10 md:py-8">
              <main className="flex-1">{children}</main>
              <Footer mode={mode} isAdmin={session.user.role === "admin"} />
            </div>
            <ChartTooltip />
          </div>
        ) : (
          <NoAccess email={session.email} />
        )}
      </body>
    </html>
  );
}
