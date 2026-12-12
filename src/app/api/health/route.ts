import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

export async function GET() {
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const requiresAccessToken = Boolean(process.env.AUDIT_ACCESS_TOKEN?.trim());
  const supabaseConfigured = isSupabaseConfigured();

  return NextResponse.json(
    {
      status: "ok",
      service: "verdictiq",
      timestamp: new Date().toISOString(),
      capabilities: {
        deterministicEngine: true,
        aiConfigured,
        configuredModel: aiConfigured ? model : null,
        requiresAccessToken,
        supabaseConfigured,
      },
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
