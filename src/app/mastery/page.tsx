import React from "react";
import { MasteryClient } from "@/components/dashboard/mastery-client";
import { AppShell } from "@/components/layout/app-shell";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { loadUserAnalyticsSnapshot } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function MasteryPage() {
  const snapshot = await loadUserAnalyticsSnapshot();
  if (!snapshot.configured || !snapshot.authenticated) {
    return (
      <AppShell pageTitle="Topic Mastery">
        <SupabaseSetupOrAuthCard
          configured={snapshot.configured}
          featureName="Topic Mastery"
        />
      </AppShell>
    );
  }
  return <MasteryClient initialSnapshot={snapshot} />;
}
