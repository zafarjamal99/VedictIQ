import { NextResponse } from "next/server";
import { z } from "zod";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

const connectSchema = z.object({
  username: z.string().trim().max(60).nullable(),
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
  const parsed = connectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid username" }, { status: 400 });
  }

  const username = parsed.data.username?.trim() || null;

  if (!username) {
    await supabase
      .from("profiles")
      .update({ leetcode_username: null })
      .eq("id", user.id);

    return NextResponse.json({ ok: true, connected: false, publicProfile: null });
  }

  // Verify public username exists via LeetCode public API before linking
  const lookup = await leetCodeProvider.getPublicProfile(username);
  if (!lookup.ok || !lookup.profile) {
    return NextResponse.json(
      {
        ok: false,
        error:
          lookup.error ??
          `Could not verify public LeetCode profile "${username}".`,
      },
      { status: 404 },
    );
  }

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, leetcode_username: lookup.profile.username }, { onConflict: "id" });

  if (error) {
    return NextResponse.json(
      { ok: false, error: "Failed to save LeetCode username." },
      { status: 500 },
    );
  }

  await supabase.from("user_activity").insert({
    user_id: user.id,
    activity_type: "leetcode_profile_connected",
    metadata: { username: lookup.profile.username },
  });

  return NextResponse.json({
    ok: true,
    connected: true,
    publicProfile: lookup.profile,
  });
}
