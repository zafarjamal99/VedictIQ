import { NextResponse } from "next/server";
import { cacheProblemsInDatabase } from "@/lib/db/queries";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const cleanSlug = decodeURIComponent(slug).trim().toLowerCase();

  const { supabase, user } = await getAuthenticatedUser();
  if (supabase && user) {
    const { data: existing } = await supabase
      .from("problems")
      .select("*")
      .eq("source", "leetcode")
      .eq("slug", cleanSlug)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ ok: true, problem: existing, source: "cached_db" });
    }
  }

  const live = await leetCodeProvider.getProblem(cleanSlug);
  if (!live.ok || !live.problem) {
    return NextResponse.json(
      { ok: false, error: live.error ?? "Problem metadata unavailable." },
      { status: 404 },
    );
  }

  const [persisted] = await cacheProblemsInDatabase([live.problem]);
  return NextResponse.json({
    ok: true,
    problem: persisted ?? live.problem,
    source: "leetcode_live",
  });
}
