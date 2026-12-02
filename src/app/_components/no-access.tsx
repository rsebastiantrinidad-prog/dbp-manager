import Image from "next/image";
import { Driver } from "./driver";

export function NoAccess({ email }: { email: string | null }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <Image src="/brand/dbp-isotipo.svg" alt="Driven By People" width={56} height={56} className="dark:hidden" />
      <Image src="/brand/dbp-isotipo-blanco.svg" alt="Driven By People" width={56} height={56} className="hidden dark:block" />
      <Driver name="equipo" size={360} priority className="w-72" />
      <h1 className="font-display text-4xl font-bold tracking-wide">Sin acceso</h1>
      <p className="max-w-sm text-muted">
        {email
          ? `La cuenta ${email} no está habilitada en el Manager. Pedile una invitación al administrador.`
          : "No pudimos verificar tu identidad. Entrá desde el enlace del Manager para iniciar sesión."}
      </p>
    </main>
  );
}
