import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

const updateProfileSchema = z.object({
  full_name: z.string().trim().max(120).optional(),
  preferred_language: z
    .enum(["cpp", "python", "java", "javascript", "rust", "other"])
    .optional(),
  experience_level: z.string().trim().max(60).optional(),
  target_difficulty: z.string().trim().max(40).optional(),
  learning_goals: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  onboarding_completed: z.boolean().optional(),
});

export async function GET() {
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

  const [{ data: profile }, { data: syncLogs }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("sync_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("synced_at", { ascending: false })
      .limit(5),
  ]);

  return NextResponse.json({
    user: { id: user.id, email: user.email },
    profile,
    syncLogs: syncLogs ?? [],
  });
}

export async function PATCH(request: Request) {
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
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile update payload" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        ...parsed.data,
      },
      { onConflict: "id" },
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 },
    );
  }

  return NextResponse.json({ profile: data });
}

export async function DELETE() {
  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured || !supabase || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Delete all user-owned activity tables cleanly under RLS
  await Promise.all([
    supabase.from("practice_sessions").delete().eq("user_id", user.id),
    supabase.from("submissions").delete().eq("user_id", user.id),
    supabase.from("audit_reports").delete().eq("user_id", user.id),
    supabase.from("topic_mastery").delete().eq("user_id", user.id),
    supabase.from("mistake_records").delete().eq("user_id", user.id),
    supabase.from("recommendations").delete().eq("user_id", user.id),
  ]);

  return NextResponse.json({ ok: true });
}
