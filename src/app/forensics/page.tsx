import React from "react";
import { ForensicsClient } from "@/components/dashboard/forensics-client";
import { AppShell } from "@/components/layout/app-shell";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { loadUserAnalyticsSnapshot } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function ForensicsPage() {
  const snapshot = await loadUserAnalyticsSnapshot();
  if (!snapshot.configured || !snapshot.authenticated) {
    return (
      <AppShell pageTitle="Mistake Forensics">
        <SupabaseSetupOrAuthCard
          configured={snapshot.configured}
          featureName="Mistake Forensics"
        />
      </AppShell>
    );
  }
  return <ForensicsClient initialSnapshot={snapshot} />;
}
