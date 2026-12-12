import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { VerificationBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CATEGORY_DEFINITIONS } from "@/lib/audit/scoring";

export const metadata = {
  title: "Methodology",
};

export default function MethodologyPage() {
  return (
    <AppShell pageTitle="Methodology">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 space-y-10">
        <section className="space-y-2 border-b border-[var(--border-subtle)] pb-6">
          <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Audit methodology & data provenance
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            How VerdictIQ separates deterministic structural verification from AI-assisted semantic review, computes practice telemetry, and enforces contest integrity.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-8 border-b border-[var(--border-subtle)] pb-8 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              1. Deterministic rule engine
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Executes locally in TypeScript with zero API keys. Parses constraint bounds, catches contradictory inequalities (`low &gt; high`), flags conflicting sample outputs, estimates theoretical operation growth against time budgets, flags 32-bit integer overflow risks, and runs predefined oracle checks on bundled demo problems.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              2. Schema-constrained AI engine
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Single structured-JSON Gemini call (`@google/genai`) validated via Zod with at most one bounded schema-repair retry. Evaluates statement ambiguity, editorial proof gaps, unintended solutions, and cross-section consistency while treating all submitted materials strictly as untrusted data.
            </p>
          </div>
        </section>

        <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Weighted scoring rubric (v1.0.0)
          </h3>
          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {CATEGORY_DEFINITIONS.map((cat) => (
              <div
                key={cat.id}
                className="py-3 flex items-center justify-between text-sm"
              >
                <span className="text-[var(--text-primary)]">{cat.label}</span>
                <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                  {Math.round(cat.weight * 100)}%
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Duplicate findings across deterministic and AI engines are merged. Unassessed categories receive <code className="font-mono">Not Assessed</code> instead of 100, and overall scores normalize exclusively across assessed categories. Verified structural critical findings override favorable numeric scores and block <code className="font-mono">Review-ready</code> status.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-8 border-b border-[var(--border-subtle)] pb-8 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Difficulty heuristic weights
            </h3>
            <ul className="space-y-1 font-mono text-xs text-[var(--text-secondary)]">
              <li>Algorithmic knowledge ............ 30%</li>
              <li>Reasoning complexity ............. 30%</li>
              <li>Implementation complexity ........ 20%</li>
              <li>Edge-case sensitivity ............ 10%</li>
              <li>Optimization requirements ........ 10%</li>
            </ul>
            <p className="text-xs text-[var(--text-muted)] pt-1">
              Estimates serve as setter decision-support bands, not official Codeforces ratings.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Verification tags
            </h3>
            <div className="space-y-2 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2.5">
                <VerificationBadge status="VERIFIED_STRUCTURAL" />
                <span>Unambiguous structural check or bundled oracle.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <VerificationBadge status="HEURISTIC" />
                <span>Mathematical growth or static code pattern heuristic.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <VerificationBadge status="AI_INFERRED" />
                <span>Model judgment requiring human setter confirmation.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <VerificationBadge status="NOT_ASSESSED" />
                <span>Missing inputs or unverified runtime conditions.</span>
              </div>
            </div>
          </div>
        </section>

        <section id="integrity" className="space-y-3 border-b border-[var(--border-subtle)] pb-8">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Responsible AI & contest integrity
          </h3>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <li>
              VerdictIQ never compiles or executes user-submitted code on the application server.
            </li>
            <li>
              VerdictIQ does not generate live contest solutions or bypass external paywalls/rate limits.
            </li>
            <li>
              Self-reported practice verdicts remain explicitly tagged <code className="font-mono">SELF_REPORTED</code> and are never labeled independently verified.
            </li>
          </ul>
        </section>

        <section id="privacy" className="space-y-4">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Privacy & storage disclosure
          </h3>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Authenticated accounts isolate user records in PostgreSQL via Supabase Row Level Security. Local problem drafts use browser <code className="font-mono">localStorage</code> (unencrypted). For confidential problem drafts that must remain offline, select <strong>Deterministic Quick Check</strong> to bypass external AI API calls.
          </p>
          <div className="pt-2">
            <Link href="/workspace">
              <Button variant="primary" size="md">
                Open Problem Auditor
              </Button>
            </Link>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
