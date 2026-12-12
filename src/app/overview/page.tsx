import React from "react";
import { AppShell } from "@/components/layout/app-shell";
import { OverviewClient } from "@/components/dashboard/overview-client";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { loadUserAnalyticsSnapshot } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const snapshot = await loadUserAnalyticsSnapshot();

  if (!snapshot.configured || !snapshot.authenticated) {
    return (
      <AppShell pageTitle="Overview">
        <SupabaseSetupOrAuthCard
          configured={snapshot.configured}
          featureName="Personal Intelligence Overview"
        />
      </AppShell>
    );
  }

  return <OverviewClient initialSnapshot={snapshot} />;
}
