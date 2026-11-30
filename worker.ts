// Worker propio: envuelve al de OpenNext (la app Next.js) y suma el handler
// `scheduled` del Cron Trigger diario: reconciliación con Linear (MVP-3).
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- el archivo puede no existir antes del primer build
// @ts-ignore -- lo genera `opennextjs-cloudflare build` (puede no existir antes del primer build)
import { default as handler } from "./.open-next/worker.js";
import { syncLinear } from "./src/lib/linear/sync";

type Env = CloudflareEnv & { LINEAR_API_KEY?: string };

export default {
  fetch: handler.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(syncLinear(env.DB, env.LINEAR_API_KEY));
  },
} satisfies ExportedHandler<Env>;
