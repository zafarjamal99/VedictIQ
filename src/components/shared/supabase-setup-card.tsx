import React from "react";
import Link from "next/link";
import { Database, Lock, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SupabaseSetupOrAuthCard({
  configured,
  featureName,
}: {
  configured: boolean;
  featureName: string;
}) {
  if (!configured) {
    return (
      <div className="mx-auto max-w-2xl py-12 px-4">
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-2.5">
              <Database className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Supabase configuration required for {featureName}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                VerdictIQ never fabricates user profiles, practice logs, or database records.
              </p>
            </div>
          </div>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            To enable user authentication, PostgreSQL persistence, Realtime synchronization, and personalized analytics, set <code className="font-mono text-xs text-[var(--text-primary)]">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="font-mono text-xs text-[var(--text-primary)]">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in <code className="font-mono text-xs">.env.local</code> and apply <code className="font-mono text-xs">supabase/migrations/202612120001_verdictiq_schema.sql</code>.
          </p>

          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3.5 font-mono text-xs text-[var(--text-secondary)] space-y-1">
            <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>.env.local</span>
            </div>
            <div>NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co</div>
            <div>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...</div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/workspace">
              <Button variant="primary" size="sm">
                Open Problem Auditor
              </Button>
            </Link>
            <Link href="/methodology">
              <Button variant="outline" size="sm">
                View Setup & Methodology
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl py-12 px-4">
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-2.5">
              <Lock className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
            </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Sign in to access {featureName}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Your practice history, analytics, and mastery records are isolated via Row Level Security.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href="/auth/login">
            <Button variant="primary" size="sm">
              Sign in
            </Button>
          </Link>
          <Link href="/auth/register">
            <Button variant="outline" size="sm">
              Create account
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
