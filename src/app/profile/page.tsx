import React from "react";
import { ProfileClient } from "@/components/dashboard/profile-client";
import { AppShell } from "@/components/layout/app-shell";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import type { SyncLogRecord, UserProfile } from "@/types/platform";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured || !supabase || !user) {
    return (
      <AppShell pageTitle="Profile & Settings">
        <SupabaseSetupOrAuthCard
          configured={configured}
          featureName="Profile & LeetCode Sync"
        />
      </AppShell>
    );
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

  return (
    <ProfileClient
      initialEmail={user.email ?? null}
      initialProfile={(profile as UserProfile | null) ?? null}
      initialSyncLogs={(syncLogs as SyncLogRecord[] | null) ?? []}
    />
  );
}
