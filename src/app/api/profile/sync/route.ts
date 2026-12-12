import { NextResponse } from "next/server";
import { cacheProblemsInDatabase } from "@/lib/db/queries";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST() {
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("leetcode_username")
    .eq("id", user.id)
    .maybeSingle();

  const username = profile?.leetcode_username?.trim();
  if (!username) {
    return NextResponse.json(
      { error: "No public LeetCode username connected." },
      { status: 400 },
    );
  }

  const [profileRes, activityRes] = await Promise.all([
    leetCodeProvider.getPublicProfile(username),
    leetCodeProvider.getAvailableActivity(username),
  ]);

  if (!profileRes.ok || !profileRes.profile) {
    await supabase.from("sync_logs").insert({
      user_id: user.id,
      provider: "leetcode",
      status: "error",
      imported_record_count: 0,
      error_message: profileRes.error ?? "Failed to reach LeetCode profile.",
    });
    return NextResponse.json(
      { error: profileRes.error ?? "Failed to sync LeetCode profile." },
      { status: 502 },
    );
  }

  let importedCount = 0;
  const activityItems = activityRes.ok ? activityRes.items : [];

  if (activityItems.length > 0) {
    // Resolve problem metadata for recent accepted slugs (bounded up to 12 to respect public rate limits)
    const uniqueSlugs = Array.from(
      new Set(activityItems.map((i) => i.titleSlug)),
    ).slice(0, 12);

    const { data: existingProblems } = await supabase
      .from("problems")
      .select("id, slug")
      .in("slug", uniqueSlugs);

    const slugToId = new Map<string, string>(
      (existingProblems ?? []).map((p) => [p.slug as string, p.id as string]),
    );

    const missingSlugs = uniqueSlugs.filter((s) => !slugToId.has(s));
    if (missingSlugs.length > 0) {
      const fetchedMeta = await Promise.all(
        missingSlugs.slice(0, 8).map((s) => leetCodeProvider.getProblem(s)),
      );
      const validProblems = fetchedMeta
        .filter((r) => r.ok && r.problem)
        .map((r) => r.problem!);
      if (validProblems.length > 0) {
        const saved = await cacheProblemsInDatabase(validProblems);
        for (const row of saved) {
          if (row.id) slugToId.set(row.slug, row.id);
        }
      }
    }

    const toInsert = activityItems
      .filter((item) => slugToId.has(item.titleSlug))
      .map((item) => ({
        user_id: user.id,
        problem_id: slugToId.get(item.titleSlug)!,
        external_submission_id: `lc_${item.id}`,
        verdict: "Accepted",
        verdict_source: "leetcode_public_import",
        submitted_at: item.timestamp,
        data_source: "leetcode_graphql_public",
        verification_status: "EXTERNAL_PUBLIC_ACCEPTED",
      }));

    if (toInsert.length > 0) {
      const { data: inserted } = await supabase
        .from("submissions")
        .upsert(toInsert, {
          onConflict: "user_id,external_submission_id",
          ignoreDuplicates: true,
        })
        .select("id");
      importedCount = inserted?.length ?? 0;
    }
  }

  const syncStatus = activityRes.ok ? "ok" : "partial";
  const { data: syncLog } = await supabase
    .from("sync_logs")
    .insert({
      user_id: user.id,
      provider: "leetcode",
      status: syncStatus,
      imported_record_count: importedCount,
      metadata: {
        publicProfile: profileRes.profile,
        recentAcFetched: activityItems.length,
      },
      error_message: activityRes.ok ? null : activityRes.error ?? null,
    })
    .select("*")
    .single();

  await supabase.from("user_activity").insert({
    user_id: user.id,
    activity_type: "leetcode_sync_completed",
    metadata: {
      username,
      importedCount,
      totalSolvedPublic: profileRes.profile.totalSolved,
    },
  });

  return NextResponse.json({
    ok: true,
    importedCount,
    publicProfile: profileRes.profile,
    recentAcceptedCount: activityItems.length,
    syncLog,
  });
}
