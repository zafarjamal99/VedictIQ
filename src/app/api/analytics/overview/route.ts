import { NextResponse } from "next/server";
import { loadUserAnalyticsSnapshot } from "@/lib/db/queries";

export const runtime = "nodejs";

export async function GET() {
  const snapshot = await loadUserAnalyticsSnapshot();
  if (!snapshot.configured) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 },
    );
  }
  if (!snapshot.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
