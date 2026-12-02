import Link from "next/link";
import { ArrowRight, CalendarClock, CircleAlert, FolderClock } from "lucide-react";
import { Driver } from "./driver";

const HOUR = new Intl.DateTimeFormat("es-AR", { hour: "numeric", hour12: false, timeZone: "America/Argentina/Cordoba" });
const DATE = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Argentina/Cordoba" });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function greeting(now: Date) {
  const h = Number(HOUR.format(now));
  return h < 12 ? "Buen día" : h < 20 ? "Buenas tardes" : "Buenas noches";
}

/**
 * Banda de bienvenida del Dash: saludo, la semana en tres números accionables
 * y un Driver que cambia con el estado (festejo si no hay nada pendiente).
 */
export function DashHero({
  name,
  week,
  quarterLabel,
  pace,
  attention,
  followUps,
  lateProjects,
}: {
  name: string | null;
  week: number;
  quarterLabel: string;
  pace: number | null;
  attention: number;
  followUps: number;
  lateProjects: number;
}) {
  const now = new Date();
  const facts = [
    { icon: CircleAlert, value: attention, label: attention === 1 ? "tema para atender" : "temas para atender", href: "#atencion" },
    { icon: CalendarClock, value: followUps, label: followUps === 1 ? "seguimiento esta semana" : "seguimientos esta semana", href: "/comercial?tab=planificacion" },
    { icon: FolderClock, value: lateProjects, label: lateProjects === 1 ? "proyecto atrasado" : "proyectos atrasados", href: "/operaciones?tab=proyectos" },
  ];
  return (
    <section className="hero leaf animate-fade-up relative mb-6 flex items-center gap-6 overflow-hidden px-6 py-6 md:px-8">
      <div className="relative z-10 flex flex-1 flex-col gap-4">
        <div>
          <p className="text-sm font-semibold opacity-85">{capitalize(DATE.format(now))} · Semana {week} · {quarterLabel}</p>
          <h1 className="font-display mt-1 text-4xl leading-none font-bold tracking-wide md:text-5xl">
            {greeting(now)}
            {name ? `, ${name}` : ""}
          </h1>
          <p className="mt-2 max-w-xl text-sm opacity-90">
            {attention === 0 ? "No hay nada pendiente: buen momento para planificar la semana." : "Esto es lo que pide tu atención para decidir esta semana."}
            {pace != null && ` Vamos por el ${pace}% del trimestre.`}
          </p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {facts.map((f) => (
            <li key={f.label}>
              <Link href={f.href} className="press group inline-flex items-center gap-2 rounded-xl bg-hero-chip px-3 py-2 text-sm backdrop-blur hover:bg-white/20">
                <f.icon aria-hidden className="size-4 opacity-90" />
                <span className="font-display text-2xl leading-none font-bold">{f.value}</span>
                <span className="opacity-90">{f.label}</span>
                <ArrowRight aria-hidden className="size-3.5 opacity-0 transition-opacity group-hover:opacity-90" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="relative hidden shrink-0 lg:block" aria-hidden>
        <div className="absolute inset-4 rounded-full bg-white/25 blur-2xl" />
        <Driver name={attention === 0 ? "festejo" : "equipo"} size={360} priority className="relative -my-6 w-80 rounded-3xl" />
      </div>
    </section>
  );
}
