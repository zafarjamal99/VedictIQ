import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

const patchSessionSchema = z.object({
  status: z.enum(["active", "paused", "completed", "abandoned"]).optional(),
  active_duration_seconds: z.number().int().min(0).max(86_400).optional(),
  language: z
    .enum(["cpp", "python", "java", "javascript", "rust", "other"])
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 },
    );
  }
  if (!supabase || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid practice session update" },
      { status: 400 },
    );
  }

  const updatePayload: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status === "completed" || parsed.data.status === "abandoned") {
    updatePayload.completed_at = new Date().toISOString();
  }

  const { data: session, error } = await supabase
    .from("practice_sessions")
    .update(updatePayload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*, problem:problems(*)")
    .single();

  if (error || !session) {
    return NextResponse.json(
      { error: "Practice session not found or unauthorized" },
      { status: 404 },
    );
  }

  if (parsed.data.status === "completed" || parsed.data.status === "abandoned") {
    await supabase.from("user_activity").insert({
      user_id: user.id,
      activity_type: `practice_session_${parsed.data.status}`,
      related_entity_id: session.id,
      metadata: { duration_seconds: session.active_duration_seconds },
    });
  }

  return NextResponse.json({ ok: true, session });
}
