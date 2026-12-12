import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheProblemsInDatabase } from "@/lib/db/queries";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

const startPracticeSchema = z.object({
  problemId: z.string().uuid().optional(),
  slug: z.string().trim().min(1).max(160).optional(),
  language: z
    .enum(["cpp", "python", "java", "javascript", "rust", "other"])
    .default("cpp"),
});

export async function POST(request: Request) {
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
  const parsed = startPracticeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid problemId or slug is required" },
      { status: 400 },
    );
  }

  let problemId = parsed.data.problemId;
  if (!problemId && parsed.data.slug) {
    const cleanSlug = parsed.data.slug.toLowerCase();
    const { data: existing } = await supabase
      .from("problems")
      .select("id")
      .eq("slug", cleanSlug)
      .maybeSingle();

    if (existing?.id) {
      problemId = existing.id as string;
    } else {
      const live = await leetCodeProvider.getProblem(cleanSlug);
      if (!live.ok || !live.problem) {
        return NextResponse.json(
          { error: live.error ?? "Problem metadata could not be resolved." },
          { status: 404 },
        );
      }
      const [saved] = await cacheProblemsInDatabase([live.problem]);
      problemId = saved?.id;
    }
  }

  if (!problemId) {
    return NextResponse.json(
      { error: "Unable to resolve problem record." },
      { status: 400 },
    );
  }

  const { data: session, error } = await supabase
    .from("practice_sessions")
    .insert({
      user_id: user.id,
      problem_id: problemId,
      status: "active",
      language: parsed.data.language,
      active_duration_seconds: 0,
    })
    .select("*, problem:problems(*)")
    .single();

  if (error || !session) {
    return NextResponse.json(
      { error: "Failed to start practice session." },
      { status: 500 },
    );
  }

  await supabase.from("user_activity").insert({
    user_id: user.id,
    activity_type: "practice_session_started",
    related_entity_id: session.id,
    metadata: { problem_id: problemId },
  });

  return NextResponse.json({ ok: true, session });
}
