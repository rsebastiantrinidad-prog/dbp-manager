# DBP Manager

Sistema operativo de Driven By People: Dash general con objetivos por Q y los módulos
Comercial, Marketing, Operaciones y Finanzas. Nombre provisorio.

La especificación vive en Linear, en el proyecto **DBP Manager — Sistema integral**:

- *Documento funcional*: qué hace cada pantalla y cada regla.
- *Spec técnico*: cómo se construye (arquitectura, modelo de datos, plan del MVP-1).
- *Historial de decisiones*: rondas de preguntas y versiones.

Si el código y esos documentos no coinciden, valen los documentos.

## Stack

Next.js 16 (App Router) adaptado con OpenNext sobre Cloudflare Workers, D1 como base,
Cloudflare Access para el login. Misma cuenta de Cloudflare que PoM, con su propio
Worker (`dbp-manager`) y su propia base (`manager-db`).

## Estructura

```
src/lib/time/        día, semana y Q en hora de Córdoba
src/lib/money/       centavos, monedas y conversión
src/lib/okr/         avance de KR, ritmo del Q y semáforo
src/lib/commercial/  reglas de leads (MVP-1, paso 6)
src/lib/import/      importación de Scrappy (MVP-1, paso 7)
src/lib/db/          acceso a D1, solo del lado del servidor
src/lib/auth/        verificación de Access y sesión
src/app/             interfaz
migrations/          SQL de D1, numerado
seed/                datos inventados para desarrollo local
```

Las reglas de negocio son funciones puras con pruebas: reciben datos y "hoy" en
Córdoba, y devuelven un valor. Las pantallas no recalculan.

## Desarrollo local

```powershell
npm install
copy .dev.vars.example .dev.vars   # completar DEV_USER_EMAIL con cualquier mail
npm run db:migrate:local
npm run dev
```

Con `DATA_MODE=local` la app usa un usuario simulado (`DEV_USER_EMAIL`) y muestra la
franja "Desarrollo local". El usuario simulado nunca funciona con `DATA_MODE=real`.

Pruebas y chequeos:

```powershell
npm test
npm run typecheck
npm run lint
```

## Primer despliegue (pendiente)

1. Revisar en el panel de Cloudflare cuántas bases D1 y Cron Triggers usa la cuenta.
2. `npx wrangler d1 create manager-db` y copiar el `database_id` en `wrangler.jsonc`.
3. Crear la aplicación de Access para `dbp-manager.<subdominio>.workers.dev` con la
   política "Cloudflare account" y copiar el AUD y el dominio del equipo en `vars`.
4. `npm run db:migrate:remote` y `npm run deploy`.
5. Entrar: la primera identidad reclama al dueño y queda como admin.

Antes de cada migración en `real`: exportación SQL fechada fuera del repo
(`npx wrangler d1 export manager-db --remote --output ../respaldos/manager-AAAA-MM-DD.sql`).

## Importar leads

- **Scrappy:** Comercial → «Importar de Scrappy», con el CSV de «Mis prospectos». Muestra una vista
  previa (nuevos, actualizados y omitidos) antes de escribir. Reimportar no duplica: reconoce por el id de
  Scrappy y, si falta, por empresa y teléfono. Solo actualiza datos de Scrappy; la etapa, el estado y la
  próxima acción se llevan en el manager.
- **Leads de Linear:** se migran una sola vez con un SQL que vive fuera del repo
  (`../DBP-Manager-datos/`), porque tiene datos reales.

## Datos de desarrollo

`npm run db:seed:local` carga leads inventados marcados "(demo)" en la base local.

## Datos personales

Los leads son datos personales (Ley 25.326) y el repo es **público**. Nunca se suben
datos reales, exports de Scrappy ni `.dev.vars`. Las pruebas y el seed usan datos inventados.
