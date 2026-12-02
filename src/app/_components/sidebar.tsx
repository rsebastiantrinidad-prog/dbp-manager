"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Briefcase, Download, Handshake, LayoutDashboard, Megaphone, Monitor, Moon, Settings, Sun, Wallet, type LucideIcon } from "lucide-react";
import { setThemeAction } from "@/app/actions/theme";
import { THEME_LABEL, type Theme } from "@/lib/theme";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Solo lo ve un admin. */
  adminOnly?: boolean;
}

const MAIN: NavItem[] = [
  { href: "/", label: "Dash general", icon: LayoutDashboard },
  { href: "/comercial", label: "Comercial", icon: Handshake },
  { href: "/marketing", label: "Marketing", icon: Megaphone },
  { href: "/operaciones", label: "Operaciones", icon: Briefcase },
  { href: "/finanzas", label: "Finanzas", icon: Wallet, adminOnly: true },
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

function Item({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`press flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-sm whitespace-nowrap transition-colors ${
        active ? "bg-violet font-semibold text-violet-fg shadow-[0_6px_16px_-8px_rgb(102_30_218/0.8)]" : "text-sidebar-fg hover:bg-sidebar-hover"
      }`}
    >
      <Icon aria-hidden className="size-4" />
      <span>{item.label}</span>
    </Link>
  );
}

const THEME_ICON: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

/** Selector de tema: sistema, claro u oscuro. */
function ThemeSwitch({ theme }: { theme: Theme }) {
  return (
    <form action={setThemeAction} role="group" aria-label="Tema" className="flex shrink-0 items-center gap-0.5 rounded-xl bg-sidebar-hover p-1">
      {(["system", "light", "dark"] as const).map((t) => {
        const Icon = THEME_ICON[t];
        return (
          <button
            key={t}
            type="submit"
            name="theme"
            value={t}
            aria-pressed={theme === t}
            title={`Tema: ${THEME_LABEL[t]}`}
            className={`press grid size-8 place-items-center rounded-lg ${theme === t ? "bg-white/15 text-white" : "text-sidebar-muted hover:text-white"}`}
          >
            <Icon aria-hidden className="size-4" />
            <span className="sr-only">{THEME_LABEL[t]}</span>
          </button>
        );
      })}
    </form>
  );
}

/**
 * Menú lateral global (funcional, sección 5): turquesa profundo con el ítem
 * activo en violeta. Escritorio primero; en el celular pasa a una fila con
 * desplazamiento horizontal.
 */
export function Sidebar({ isAdmin, theme }: { isAdmin: boolean; theme: Theme }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Menú principal"
      className="sidebar sticky top-0 z-20 flex shrink-0 items-center gap-1 overflow-x-auto px-3 py-2 md:h-dvh md:w-64 md:flex-col md:items-stretch md:overflow-visible md:px-4 md:py-6"
    >
      <Link href="/" className="mr-2 flex shrink-0 items-center gap-2.5 px-2 md:mb-8 md:mr-0">
        <Image src="/brand/dbp-isotipo-blanco.svg" alt="" width={30} height={30} priority />
        <span className="flex flex-col leading-none">
          <span className="font-display text-2xl font-bold tracking-wide text-white">Manager</span>
          <span className="hidden text-[11px] font-semibold tracking-[0.14em] text-sidebar-muted uppercase md:block">Driven By People</span>
        </span>
      </Link>
      <p className="mb-2 hidden px-3 text-[11px] font-bold tracking-[0.14em] text-sidebar-muted uppercase md:block">Verticales</p>
      {MAIN.filter((item) => isAdmin || !item.adminOnly).map((item) => (
        <Item key={item.href} item={item} pathname={pathname} />
      ))}
      <div className="flex shrink-0 items-center gap-1 md:mt-auto md:flex-col md:items-stretch md:border-t md:border-sidebar-line md:pt-4">
        {isAdmin && (
          <>
            <Item item={{ href: "/exportar", label: "Exportar", icon: Download }} pathname={pathname} />
            <Item item={{ href: "/config", label: "Config", icon: Settings }} pathname={pathname} />
          </>
        )}
        <div className="flex items-center justify-between gap-2 px-1 md:mt-3">
          <span className="hidden text-xs font-semibold text-sidebar-muted md:inline">Tema</span>
          <ThemeSwitch theme={theme} />
        </div>
      </div>
    </nav>
  );
}
