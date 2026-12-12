import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import {
  ReadinessBadge,
  SeverityBadge,
  VerificationBadge,
} from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#000000] flex flex-col">
      {/* Clean Black Navigation Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#000000] text-[#FFFFFF]">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
            >
              <VerdictIQLogo size={22} showWordmark variant="inverse" />
            </Link>

            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center gap-6 text-sm"
            >
              <a
                href="#product"
                className="text-[#B3B3B3] transition-colors hover:text-[#FFFFFF]"
              >
                Product
              </a>
              <Link
                href="/problems"
                className="text-[#B3B3B3] transition-colors hover:text-[#FFFFFF]"
              >
                Problem Explorer
              </Link>
              <Link
                href="/methodology"
                className="text-[#B3B3B3] transition-colors hover:text-[#FFFFFF]"
              >
                Methodology
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              className="hidden sm:inline-block rounded-[6px] px-3 py-2 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F]"
            >
              Log in
            </Link>
            <Link
              href="/workspace"
              className="inline-flex h-10 items-center justify-center rounded-[6px] bg-[#FFFFFF] px-4 text-sm font-medium text-[#000000] transition-colors hover:bg-[#E8E8E8]"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Bold Asymmetric Hero (White Surface) */}
        <section className="bg-[#FFFFFF]">
          <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-8 sm:py-24">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-6">
                <h1 className="text-5xl font-semibold tracking-[-0.035em] text-[#000000] sm:text-6xl lg:text-[68px] lg:leading-[1.03]">
                  Better problems.
                  <br />
                  Better programmers.
                </h1>

                <p className="max-w-lg text-base leading-relaxed text-[#545454]">
                  Audit competitive programming problems, understand your performance and build stronger problem-solving skills with real data.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link href="/workspace">
                    <Button
                      variant="primary"
                      size="lg"
                      className="bg-[#000000] text-[#FFFFFF] hover:bg-[#262626]"
                    >
                      <span>Get started</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link href="/problems">
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-[#DADADA] bg-[#FFFFFF] text-[#000000] hover:bg-[#F6F6F6]"
                    >
                      <span>Explore problems</span>
                    </Button>
                  </Link>
                </div>

                <p className="text-xs text-[#757575]">
                  Precision before publication. Built for problem setters, contest organizers, and serious practitioners.
                </p>
              </div>

              {/* Refined Product Preview (Clearly Labeled Example) */}
              <div className="lg:col-span-6">
                <div className="rounded-[8px] border border-[#DADADA] bg-[#FFFFFF]">
                  <div className="flex items-center justify-between gap-3 border-b border-[#E8E8E8] bg-[#F6F6F6] px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#000000]">
                        Maximum Prefix Energy Balance
                      </div>
                      <div className="text-xs text-[#757575]">
                        Illustrative example report — Demo 2
                      </div>
                    </div>
                    <ReadinessBadge readiness="Needs revision" />
                  </div>

                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="grid grid-cols-3 divide-x divide-[#E8E8E8]">
                      <div className="pr-4">
                        <div className="text-xs text-[#757575]">Quality assessment</div>
                        <div className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#000000]">
                          78
                          <span className="text-sm font-normal text-[#757575]">
                            /100
                          </span>
                        </div>
                      </div>
                      <div className="px-4">
                        <div className="text-xs text-[#757575]">Est. difficulty</div>
                        <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#000000]">
                          1200–1400
                        </div>
                      </div>
                      <div className="pl-4">
                        <div className="text-xs text-[#757575]">Coverage</div>
                        <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#000000]">
                          100%
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-[#E8E8E8] pt-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#000000]">
                          Constraint & complexity consistency
                        </span>
                        <span className="font-mono tabular-nums text-[#DC2626]">
                          51 / 100
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#EEEEEE]">
                        <div className="h-full w-[51%] bg-[#DC2626]" />
                      </div>
                    </div>

                    <div className="border-t border-[#E8E8E8] pt-4 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity="critical" />
                        <VerificationBadge status="HEURISTIC" />
                      </div>
                      <div className="text-sm font-medium text-[#000000]">
                        Potential 32-bit integer overflow in reference solution
                      </div>
                      <div className="rounded-[6px] border border-[#E8E8E8] bg-[#F6F6F6] px-3 py-2 font-mono text-xs text-[#545454]">
                        n &lt;= 200,000 and |a_i| &lt;= 10^9 yield sums up to ~2e14 (&gt; 2^31 - 1); C++ code uses `int total_sum = 0;`
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#E8E8E8] pt-3 text-xs">
                      <span className="text-[#757575]">
                        Deterministic rule engine output
                      </span>
                      <Link
                        href="/workspace?demo=demo-hidden-overflow"
                        className="inline-flex items-center gap-1 font-medium text-[#000000] hover:underline"
                      >
                        <span>Inspect and fix in auditor</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Alternating Soft-Gray Section: Primary Workflows */}
        <section id="product" className="bg-[#F6F6F6] border-y border-[#E8E8E8]">
          <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-8 sm:py-20 space-y-12">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#000000] sm:text-3xl">
                Designed for the full problem lifecycle
              </h2>
              <p className="text-sm leading-relaxed text-[#545454]">
                Separate pre-publication setter auditing from personal practice telemetry — with zero fabricated metrics.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-8 border-t border-[#DADADA] pt-10 md:grid-cols-3">
              <div className="space-y-2">
                <div className="font-mono text-xs text-[#757575]">01</div>
                <h3 className="text-base font-semibold text-[#000000]">
                  Audit problem quality
                </h3>
                <p className="text-sm leading-relaxed text-[#545454]">
                  Validate problem statements, inequalities, complexity growth, sample consistency, reference code, editorials, and test strategies before publication.
                </p>
              </div>

              <div className="space-y-2 md:border-l md:border-[#DADADA] md:pl-8">
                <div className="font-mono text-xs text-[#757575]">02</div>
                <h3 className="text-base font-semibold text-[#000000]">
                  Discover real problems & track practice
                </h3>
                <p className="text-sm leading-relaxed text-[#545454]">
                  Filter live LeetCode metadata, launch timed practice sessions, log self-reported verdicts, and run post-practice mistake forensics.
                </p>
              </div>

              <div className="space-y-2 md:border-l md:border-[#DADADA] md:pl-8">
                <div className="font-mono text-xs text-[#757575]">03</div>
                <h3 className="text-base font-semibold text-[#000000]">
                  Understand weaknesses with real data
                </h3>
                <p className="text-sm leading-relaxed text-[#545454]">
                  Track acceptance rates, solve times, concept prerequisite gaps, and evidence-backed next-problem recommendations from your actual history.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* White Section: Editorial Split Feature Showcase */}
        <section className="bg-[#FFFFFF]">
          <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-8 sm:py-20 space-y-16">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 space-y-3">
                <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#000000]">
                  Transparent rubric & provenance
                </h2>
                <p className="text-sm leading-relaxed text-[#545454]">
                  Deterministic checks run independently of AI inference. Every finding discloses whether it is structurally verified, heuristically estimated, or AI-inferred — and unassessed categories are never disguised as perfect scores.
                </p>
                <div className="pt-2">
                  <Link
                    href="/methodology"
                    className="text-sm font-medium text-[#000000] underline underline-offset-4 hover:text-[#545454]"
                  >
                    Read the scoring rubric
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 border-t border-[#E8E8E8] pt-6 sm:border-t-0 sm:border-l sm:pl-10 sm:pt-0 space-y-4">
                {[
                  ["Statement clarity & consistency", "20%"],
                  ["Constraint & complexity consistency", "20%"],
                  ["Test & edge-case coverage", "20%"],
                  ["Sample consistency", "15%"],
                  ["Editorial quality", "15%"],
                  ["Cross-section consistency", "10%"],
                ].map(([label, weight]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between border-b border-[#E8E8E8] pb-3 text-sm"
                  >
                    <span className="text-[#000000]">{label}</span>
                    <span className="font-mono text-xs tabular-nums text-[#545454]">
                      {weight}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Soft-Gray Section: Responsible AI & Contest Integrity */}
        <section className="bg-[#F6F6F6] border-t border-[#E8E8E8]">
          <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-lg font-semibold text-[#000000]">
                Built for contest integrity and verifiable engineering
              </h2>
              <p className="text-sm leading-relaxed text-[#545454]">
                VerdictIQ never executes arbitrary user code on the server, never provides live contest assistance, and never fabricates ratings, acceptance counts, or hidden test coverage.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link href="/auth/register">
                <Button
                  variant="primary"
                  size="md"
                  className="bg-[#000000] text-[#FFFFFF] hover:bg-[#262626]"
                >
                  Create account
                </Button>
              </Link>
              <Link href="/workspace">
                <Button
                  variant="outline"
                  size="md"
                  className="border-[#DADADA] bg-[#FFFFFF] text-[#000000] hover:bg-[#EEEEEE]"
                >
                  Open Problem Auditor
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Sophisticated Black Footer */}
      <footer className="bg-[#000000] text-[#FFFFFF] py-12">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
          <VerdictIQLogo size={22} showWordmark showTagline variant="inverse" />
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#B3B3B3]">
            <Link href="/workspace" className="hover:text-[#FFFFFF]">
              Product
            </Link>
            <Link href="/problems" className="hover:text-[#FFFFFF]">
              Problem Explorer
            </Link>
            <Link href="/methodology" className="hover:text-[#FFFFFF]">
              Methodology
            </Link>
            <Link href="/methodology#privacy" className="hover:text-[#FFFFFF]">
              Privacy
            </Link>
            <Link href="/methodology#integrity" className="hover:text-[#FFFFFF]">
              Responsible AI
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
