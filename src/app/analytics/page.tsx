import React from "react";
import { AnalyticsClient } from "@/components/dashboard/analytics-client";
import { AppShell } from "@/components/layout/app-shell";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { loadUserAnalyticsSnapshot } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const snapshot = await loadUserAnalyticsSnapshot();
  if (!snapshot.configured || !snapshot.authenticated) {
    return (
      <AppShell pageTitle="Performance Analytics">
        <SupabaseSetupOrAuthCard
          configured={snapshot.configured}
          featureName="Performance Analytics"
        />
      </AppShell>
    );
  }
  return <AnalyticsClient initialSnapshot={snapshot} />;
}
