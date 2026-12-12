import { NextResponse } from "next/server";
import { cacheProblemsInDatabase } from "@/lib/db/queries";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import type { CatalogProblem, ProblemDifficulty } from "@/types/platform";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query") ?? undefined;
  const diffParam = searchParams.get("difficulty");
  const difficulty: ProblemDifficulty | "All" =
    diffParam === "Easy" || diffParam === "Medium" || diffParam === "Hard"
      ? diffParam
      : "All";
  const tagsParam = searchParams.get("tags");
  const tags = tagsParam
    ? tagsParam
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : undefined;
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 25)));
  const skip = Math.max(0, Number(searchParams.get("skip") ?? 0));
  const excludePremium = searchParams.get("excludePremium") !== "false";

  const live = await leetCodeProvider.searchProblems({
    query,
    difficulty,
    tags,
    limit,
    skip,
    excludePremium,
  });

  if (live.ok) {
    const persisted = await cacheProblemsInDatabase(live.problems);
    return NextResponse.json({
      ...live,
      problems: persisted,
    });
  }

  // Transparent cached fallback ONLY from real previously fetched database records
  const { supabase, user } = await getAuthenticatedUser();
  if (supabase && user) {
    let dbQuery = supabase
      .from("problems")
      .select("*")
      .order("fetched_at", { ascending: false })
      .limit(limit);

    if (difficulty !== "All") {
      dbQuery = dbQuery.eq("difficulty", difficulty);
    }
    if (excludePremium) {
      dbQuery = dbQuery.eq("is_premium", false);
    }
    if (query?.trim()) {
      dbQuery = dbQuery.ilike("title", `%${query.trim()}%`);
    }

    const { data } = await dbQuery;
    const rows = (data as CatalogProblem[] | null) ?? [];
    if (rows.length > 0) {
      return NextResponse.json({
        ok: true,
        total: rows.length,
        problems: rows,
        source: "cached_db",
        samplingNote: `Live LeetCode provider unavailable (${live.error}). Displaying ${rows.length} previously cached metadata records (last synced ${rows[0].fetched_at}).`,
        error: live.error,
      });
    }
  }

  return NextResponse.json(
    {
      ok: false,
      total: 0,
      problems: [],
      source: "unavailable",
      samplingNote:
        "Live LeetCode API is unreachable and no cached problem metadata exists yet.",
      error: live.error ?? "External problem provider unavailable.",
    },
    { status: 503 },
  );
}
