"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Link2,
  LogOut,
  RefreshCw,
  Trash2,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  FieldLabel,
  SelectInput,
  TextInput,
} from "@/components/ui/input-primitives";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatTimestamp } from "@/lib/utils";
import type {
  PublicLeetCodeProfile,
  SyncLogRecord,
  UserProfile,
} from "@/types/platform";
import type { ProgrammingLanguage } from "@/types/audit";

export function ProfileClient({
  initialEmail,
  initialProfile,
  initialSyncLogs,
}: {
  initialEmail: string | null;
  initialProfile: UserProfile | null;
  initialSyncLogs: SyncLogRecord[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(initialProfile?.full_name ?? "");
  const [preferredLang, setPreferredLang] = useState<ProgrammingLanguage>(
    initialProfile?.preferred_language ?? "cpp",
  );
  const [targetDifficulty, setTargetDifficulty] = useState(
    initialProfile?.target_difficulty ?? "medium",
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [lcUsername, setLcUsername] = useState(
    initialProfile?.leetcode_username ?? "",
  );
  const [connectedUsername, setConnectedUsername] = useState(
    initialProfile?.leetcode_username ?? "",
  );
  const [publicProfile, setPublicProfile] = useState<PublicLeetCodeProfile | null>(
    () => {
      const latestMeta = initialSyncLogs[0]?.metadata?.publicProfile as
        | PublicLeetCodeProfile
        | undefined;
      return latestMeta ?? null;
    },
  );
  const [syncLogs, setSyncLogs] = useState<SyncLogRecord[]>(initialSyncLogs);
  const [connectingLc, setConnectingLc] = useState(false);
  const [syncingLc, setSyncingLc] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingData, setClearingData] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          preferred_language: preferredLang,
          target_difficulty: targetDifficulty,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save profile preferences.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot"] });
      toast.success("Profile updated.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConnectLeetCode = async () => {
    if (!lcUsername.trim()) return;
    setConnectingLc(true);
    try {
      const res = await fetch("/api/profile/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: lcUsername.trim() }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        toast.error(body.error || "Could not verify public LeetCode username.");
        return;
      }
      setConnectedUsername(body.publicProfile.username);
      setPublicProfile(body.publicProfile);
      toast.success(`Connected public profile "${body.publicProfile.username}".`);
    } finally {
      setConnectingLc(false);
    }
  };

  const handleDisconnectLeetCode = async () => {
    setConnectingLc(true);
    try {
      await fetch("/api/profile/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: null }),
      });
      setConnectedUsername("");
      setLcUsername("");
      setPublicProfile(null);
      toast.info("Disconnected public LeetCode username.");
    } finally {
      setConnectingLc(false);
    }
  };

  const handleSyncLeetCode = async () => {
    setSyncingLc(true);
    try {
      const res = await fetch("/api/profile/sync", { method: "POST" });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        toast.error(body.error || "Synchronization failed.");
        return;
      }
      setPublicProfile(body.publicProfile);
      if (body.syncLog) {
        setSyncLogs((prev) => [body.syncLog, ...prev].slice(0, 5));
      }
      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot"] });
      toast.success(
        `Synced public LeetCode profile (${body.importedCount} new recent accepted records imported).`,
      );
    } finally {
      setSyncingLc(false);
    }
  };

  const handleClearPersonalData = async () => {
    setClearingData(true);
    try {
      const res = await fetch("/api/profile", { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete personal activity data.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot"] });
      setConfirmClearOpen(false);
      toast.success("Deleted all personal sessions, submissions, audits, and mastery records.");
    } finally {
      setClearingData(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    queryClient.clear();
    router.push("/auth/login");
    router.refresh();
  };

  return (
    <AppShell pageTitle="Profile & Settings" breadcrumbContext={initialEmail ?? ""}>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-6">
        {/* Account Details */}
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Account & Preferences
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Signed in as <span className="font-mono text-[var(--text-primary)]">{initialEmail}</span>
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="prof-name">Full Name</FieldLabel>
                  <TextInput
                    id="prof-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="prof-lang">Preferred Language</FieldLabel>
                  <SelectInput
                    id="prof-lang"
                    value={preferredLang}
                    onChange={(e) =>
                      setPreferredLang(e.target.value as ProgrammingLanguage)
                    }
                  >
                    <option value="cpp">C++</option>
                    <option value="python">Python</option>
                    <option value="java">Java</option>
                    <option value="javascript">JavaScript</option>
                    <option value="rust">Rust</option>
                  </SelectInput>
                </div>
                <div>
                  <FieldLabel htmlFor="prof-diff">Target Difficulty</FieldLabel>
                  <SelectInput
                    id="prof-diff"
                    value={targetDifficulty}
                    onChange={(e) => setTargetDifficulty(e.target.value)}
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </SelectInput>
                </div>
              </div>
              <Button type="submit" variant="primary" size="sm" loading={savingProfile}>
                Save Preferences
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Public LeetCode Connection & Sync */}
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Public LeetCode Profile Sync
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Self-reported public profile lookup. Never enter passwords or session cookies.
              </p>
            </div>
            {connectedUsername && (
              <Badge className="border-[var(--semantic-success)]/30 bg-[var(--semantic-success-bg)] text-[var(--semantic-success)]">
                Connected: {connectedUsername}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 max-w-sm">
                <FieldLabel htmlFor="lc-username">Public LeetCode Username</FieldLabel>
                <TextInput
                  id="lc-username"
                  value={lcUsername}
                  onChange={(e) => setLcUsername(e.target.value)}
                  placeholder="Enter public username..."
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  loading={connectingLc}
                  onClick={handleConnectLeetCode}
                >
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  <span>{connectedUsername ? "Update Username" : "Connect"}</span>
                </Button>
                {connectedUsername && (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      loading={syncingLc}
                      onClick={handleSyncLeetCode}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>Refresh & Sync</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="md"
                      loading={connectingLc}
                      onClick={handleDisconnectLeetCode}
                    >
                      <Unlink className="h-4 w-4" aria-hidden="true" />
                      <span>Disconnect</span>
                    </Button>
                  </>
                )}
              </div>
            </div>

            {publicProfile && (
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] font-mono">
                  <div className="p-3.5">
                    <div className="text-[11px] font-sans text-[var(--text-muted)]">
                      Total Public Solved
                    </div>
                    <div className="mt-1 text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                      {publicProfile.totalSolved}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] font-sans text-[var(--text-muted)]">
                      Easy
                    </div>
                    <div className="mt-1 text-lg font-semibold text-[var(--semantic-success)] tabular-nums">
                      {publicProfile.easySolved}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] font-sans text-[var(--text-muted)]">
                      Medium
                    </div>
                    <div className="mt-1 text-lg font-semibold text-[var(--semantic-warning)] tabular-nums">
                      {publicProfile.mediumSolved}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] font-sans text-[var(--text-muted)]">
                      Hard
                    </div>
                    <div className="mt-1 text-lg font-semibold text-[var(--semantic-critical)] tabular-nums">
                      {publicProfile.hardSolved}
                    </div>
                  </div>
                </div>

                {publicProfile.contestStats && (
                  <div className="text-xs text-[var(--text-secondary)]">
                    Contest Ranking:{" "}
                    <span className="font-mono text-[var(--text-primary)]">
                      Rating {publicProfile.contestStats.rating ?? "N/A"} •{" "}
                      {publicProfile.contestStats.attendedContestsCount} contests
                    </span>
                  </div>
                )}

                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 text-xs text-[var(--text-muted)]">
                  <strong>Provider Limitations:</strong> {publicProfile.capabilities.note}
                </div>
              </div>
            )}

            {syncLogs.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Recent Synchronization Logs
                </div>
                <div className="divide-y divide-[var(--border-subtle)] text-xs">
                  {syncLogs.map((log) => (
                    <div key={log.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">
                        {formatTimestamp(log.synced_at)} — {log.imported_record_count} record(s) imported
                      </span>
                      <Badge className="font-mono text-[10px] border-[var(--border-standard)]">
                        {log.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Data Management */}
        <Card className="border-[var(--semantic-critical)]/30">
          <CardHeader>
            <h2 className="text-sm font-semibold text-[var(--semantic-critical)]">
              Personal Data Management
            </h2>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--text-secondary)]">
              Permanently delete your persisted practice sessions, submissions, audit reports, mistake records, and topic mastery rows.
            </p>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete Activity Data</span>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <DialogContent
          title="Delete All Activity & Audit Records?"
          description="This permanently removes your user-owned practice sessions, submissions, audits, and topic mastery records from PostgreSQL."
        >
          <div className="flex items-start gap-2 rounded-[8px] border border-[var(--semantic-critical)]/30 bg-[var(--semantic-critical-bg)] p-3 text-xs text-[var(--semantic-critical)] mb-4">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>This action cannot be undone.</span>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={clearingData}
              onClick={handleClearPersonalData}
            >
              Confirm Deletion
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
