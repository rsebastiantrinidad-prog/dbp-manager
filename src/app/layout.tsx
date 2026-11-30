import type { Metadata } from "next";
import "@fontsource-variable/quicksand";
import "@fontsource-variable/smooch-sans";
import "./globals.css";
import { getSession } from "@/lib/auth/session";
import { getDataMode } from "@/lib/db";
import { Sidebar } from "./_components/sidebar";
import { NoAccess } from "./_components/no-access";
import { DataModeBanner } from "./_components/data-mode-banner";

export const metadata: Metadata = {
  title: { default: "Manager · Driven By People", template: "%s · Manager" },
  description: "Sistema operativo de Driven By People: objetivos por Q y verticales.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [session, mode] = await Promise.all([getSession(), getDataMode()]);
  return (
    <html lang="es-AR" className="h-full antialiased">
      <body className="min-h-full">
        <DataModeBanner mode={mode} />
        {session.status === "ok" ? (
          <div className="flex min-h-dvh flex-col md:flex-row">
            <Sidebar isAdmin={session.user.role === "admin"} />
            <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10">{children}</main>
          </div>
        ) : (
          <NoAccess email={session.email} />
        )}
      </body>
    </html>
  );
}
