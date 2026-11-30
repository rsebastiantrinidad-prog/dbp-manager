"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Briefcase, Download, Handshake, LayoutDashboard, Megaphone, Settings, Wallet, type LucideIcon } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Etapa en la que llega el módulo, si todavía no está. */
  soon?: string;
  /** Solo lo ve un admin. */
  adminOnly?: boolean;
}

const MAIN: NavItem[] = [
  { href: "/", label: "Dash general", icon: LayoutDashboard },
  { href: "/comercial", label: "Comercial", icon: Handshake },
  { href: "/marketing", label: "Marketing", icon: Megaphone, soon: "MVP-3" },
  { href: "/operaciones", label: "Operaciones", icon: Briefcase, soon: "MVP-3" },
  { href: "/finanzas", label: "Finanzas", icon: Wallet, adminOnly: true },
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

function Item({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const base = "press flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-sm whitespace-nowrap";
  if (item.soon) {
    return (
      <span className={`${base} text-muted/70 cursor-not-allowed`} aria-disabled="true" title={`Llega con el ${item.soon}`}>
        <Icon aria-hidden className="size-4" />
        <span>{item.label}</span>
        <span className="ml-auto hidden rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold tracking-wide md:inline">
          {item.soon}
        </span>
      </span>
    );
  }
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${base} ${active ? "bg-primary text-primary-fg font-semibold" : "text-foreground hover:bg-surface-2"}`}
    >
      <Icon aria-hidden className="size-4" />
      <span>{item.label}</span>
    </Link>
  );
}

/**
 * Menú lateral global (funcional, sección 5). Escritorio primero; en el celular
 * pasa a una fila con desplazamiento horizontal.
 */
export function Sidebar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Menú principal"
      className="sticky top-0 z-20 flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 md:h-dvh md:w-60 md:flex-col md:overflow-visible md:border-r md:border-b-0 md:px-3 md:py-5"
    >
      <Link href="/" className="mr-2 flex shrink-0 items-center gap-2 px-2 md:mb-6 md:mr-0">
        <Image src="/brand/dbp-isotipo.svg" alt="" width={28} height={28} className="dark:hidden" priority />
        <Image src="/brand/dbp-isotipo-blanco.svg" alt="" width={28} height={28} className="hidden dark:block" priority />
        <span className="font-display text-2xl leading-none font-bold tracking-wide">Manager</span>
      </Link>
      {MAIN.filter((item) => isAdmin || !item.adminOnly).map((item) => (
        <Item key={item.href} item={item} pathname={pathname} />
      ))}
      {isAdmin && (
        <div className="flex gap-1 md:mt-auto md:flex-col md:border-t md:border-line md:pt-3">
          <Item item={{ href: "/exportar", label: "Exportar", icon: Download }} pathname={pathname} />
          <Item item={{ href: "/config", label: "Config", icon: Settings }} pathname={pathname} />
        </div>
      )}
    </nav>
  );
}
