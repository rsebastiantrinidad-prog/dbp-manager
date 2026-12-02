import Image from "next/image";

/**
 * Los "Drivers": los personajes de Driven By People. Acompañan donde guían un
 * próximo paso (estados vacíos, bienvenida, logros). Son decorativos: alt
 * vacío para que los lectores de pantalla no los anuncien.
 */
export const DRIVERS = {
  /** El equipo trabajando: estado tranquilo, bienvenida. */
  equipo: "/drivers/equipo.webp",
  /** Planificando la semana (calendario, reloj, tareas). */
  planificando: "/drivers/planificando.webp",
  /** Arranque: primeros pasos, armar el plan. */
  arranque: "/drivers/arranque.webp",
  /** Festejo: nada pendiente. */
  festejo: "/drivers/festejo.webp",
  /** Logro: resultados, algo terminado. */
  logro: "/drivers/logro.webp",
} as const;

export type DriverName = keyof typeof DRIVERS;

export function Driver({ name, className = "", priority = false, size = 320 }: { name: DriverName; className?: string; priority?: boolean; size?: number }) {
  return (
    <Image
      src={DRIVERS[name]}
      alt=""
      aria-hidden
      width={size}
      height={Math.round((size * 3) / 4)}
      priority={priority}
      className={`driver-art pointer-events-none select-none ${className}`}
    />
  );
}
