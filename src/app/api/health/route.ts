import { getDb } from "@/lib/db";

/** Estado del Worker y de la base. No devuelve datos. */
export async function GET() {
  try {
    const db = await getDb();
    await db.prepare("SELECT 1").first();
    return Response.json({ ok: true, db: "ok" });
  } catch {
    return Response.json({ ok: false, db: "error" }, { status: 503 });
  }
}
