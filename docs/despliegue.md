# Despliegue del manager

Misma cuenta de Cloudflare que PoM, con su propio Worker (`dbp-manager`) y su propia base (`manager-db`).
Plan Workers Free; se pasa a Workers Paid si el Dash da errores por el límite de procesador.

Estado de la cuenta al 2026-11-30: 1 base D1 en uso (`pom-db`) de 10; PoM no usa Cron Triggers.

## Primer despliegue

1. **Base:** `npx wrangler d1 create manager-db`. Copiar el `database_id` en `wrangler.jsonc`. Si la base
   queda en otra región que `pom-db` (ENAM), ajustar `placement.region`.
2. **Access:** en Zero Trust → Access → Applications, crear una aplicación "Self-hosted" para
   `dbp-manager.pom-app.workers.dev`, con la política "Cloudflare account" (solo el dueño). Copiar el
   "Application Audience (AUD) Tag" en `ACCESS_AUD` de `wrangler.jsonc`. `ACCESS_TEAM_DOMAIN` es el mismo
   que PoM.
3. **Migraciones:** `npm run db:migrate:remote`.
4. **Deploy:** `npm run deploy`.
5. **Entrar:** la primera identidad que pasa por Access reclama al dueño y queda como admin.
6. **Leads de Linear:** `npx wrangler d1 execute manager-db --remote --file ../DBP-Manager-datos/linear-leads-2026-11-30.sql`.
7. **Objetivos:** cargar los del Q1 2027 en Config.

Sin `ACCESS_AUD` la app no deja entrar a nadie (muestra "Sin acceso"): no hay datos expuestos.

## Cada cambio

1. Respaldo antes de migrar: `npx wrangler d1 export manager-db --remote --output ../respaldos/manager-AAAA-MM-DD.sql`.
2. Probar la migración en una copia local con datos.
3. `npm run db:migrate:remote` y `npm run deploy`.

## Si PoM falla por límites

Primero pasar la cuenta a Workers Paid (sube los cupos de todo, PoM incluido). Si no alcanza, mover el
manager a otra cuenta (se pierde el binding de lectura a `pom-db` del MVP-3).
