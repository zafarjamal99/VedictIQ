import { NextResponse } from "next/server";
import { cacheProblemsInDatabase } from "@/lib/db/queries";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import type { CatalogProblem, ProblemDifficulty } from "@/types/platform";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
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
  const excludeSolved = searchParams.get("excludeSolved") === "true";
  const excludeAttempted = searchParams.get("excludeAttempted") === "true";
  const onlyAttempted = searchParams.get("onlyAttempted") === "true";
  const recentSlugs = new Set(
    (searchParams.get("recentSlugs") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

  const { supabase, user } = await getAuthenticatedUser();
  const solvedSlugs = new Set<string>();
  const attemptedSlugs = new Set<string>();

  if (supabase && user) {
    const [subsRes, sesRes] = await Promise.all([
      supabase
        .from("submissions")
        .select("verdict, problem:problems(slug)")
        .eq("user_id", user.id),
      supabase
        .from("practice_sessions")
        .select("problem:problems(slug)")
        .eq("user_id", user.id),
    ]);

    for (const row of subsRes.data ?? []) {
      const slug = (row.problem as unknown as { slug?: string } | null)?.slug;
      if (slug) {
        attemptedSlugs.add(slug);
        if (row.verdict === "Accepted") solvedSlugs.add(slug);
      }
    }
    for (const row of sesRes.data ?? []) {
      const slug = (row.problem as unknown as { slug?: string } | null)?.slug;
      if (slug) attemptedSlugs.add(slug);
    }
  }

  // Randomize window offset across real catalog (or 0 when narrow filters apply)
  const randomSkip = tags?.length ? 0 : Math.floor(Math.random() * 8) * 25;
  let candidates: CatalogProblem[] = [];
  let source: "leetcode_live" | "cached_db" = "leetcode_live";
  let samplingNote =
    "Sampled uniformly across a live 50-problem window from the filtered LeetCode catalog.";
  let providerError: string | undefined;

  const live = await leetCodeProvider.searchProblems({
    difficulty,
    tags,
    limit: 50,
    skip: randomSkip,
    excludePremium: true,
  });

  if (live.ok && live.problems.length > 0) {
    candidates = await cacheProblemsInDatabase(live.problems);
  } else {
    // Retry at skip=0 if random offset exceeded filtered catalog size
    const fallbackLive = await leetCodeProvider.searchProblems({
      difficulty,
      tags,
      limit: 50,
      skip: 0,
      excludePremium: true,
    });
    if (fallbackLive.ok && fallbackLive.problems.length > 0) {
      candidates = await cacheProblemsInDatabase(fallbackLive.problems);
    } else if (supabase && user) {
      providerError = live.error ?? fallbackLive.error;
      let dbQ = supabase
        .from("problems")
        .select("*")
        .eq("is_premium", false)
        .limit(100);
      if (difficulty !== "All") dbQ = dbQ.eq("difficulty", difficulty);
      const { data } = await dbQ;
      candidates = (data as CatalogProblem[] | null) ?? [];
      source = "cached_db";
      samplingNote = `Live LeetCode API unavailable (${providerError}). Sampled from ${candidates.length} cached problem metadata records (last synced ${candidates[0]?.fetched_at ?? "unknown"}).`;
    }
  }

  if (candidates.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error:
          providerError ??
          "No eligible real problems found for the selected filters.",
      },
      { status: 503 },
    );
  }

  let filtered = candidates.filter((p) => !p.is_premium);
  if (excludeSolved) {
    filtered = filtered.filter((p) => !solvedSlugs.has(p.slug));
  }
  if (excludeAttempted) {
    filtered = filtered.filter((p) => !attemptedSlugs.has(p.slug));
  }
  if (onlyAttempted) {
    filtered = filtered.filter((p) => attemptedSlugs.has(p.slug));
  }

  const nonRecent = filtered.filter((p) => !recentSlugs.has(p.slug));
  const pool = nonRecent.length > 0 ? nonRecent : filtered;

  if (pool.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No eligible problems matched your exclusion criteria (e.g. unsolved/attempted filters) in the retrieved subset.",
      },
      { status: 404 },
    );
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)];

  return NextResponse.json({
    ok: true,
    problem: chosen,
    source,
    poolSize: pool.length,
    samplingNote,
  });
}
