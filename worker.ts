// Worker propio: envuelve al de OpenNext (la app Next.js) y deja lugar para el
// handler `scheduled` de los Cron Triggers (sincronización con Linear, MVP-3).
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- el archivo puede no existir antes del primer build
// @ts-ignore -- lo genera `opennextjs-cloudflare build` (puede no existir antes del primer build)
import { default as handler } from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,
} satisfies ExportedHandler<CloudflareEnv>;
