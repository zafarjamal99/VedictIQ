import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  HelpCircle,
  Info,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  FindingSeverity,
  FindingSource,
  PublicationReadiness,
  VerificationStatus,
} from "@/types/audit";

export function Badge({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap text-[var(--text-secondary)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  if (severity === "critical") {
    return (
      <Badge className="border-[rgba(220,38,38,0.28)] bg-[rgba(220,38,38,0.06)] text-[var(--semantic-critical)]">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </Badge>
    );
  }
  if (severity === "warning") {
    return (
      <Badge className="border-[rgba(180,83,9,0.28)] bg-[rgba(180,83,9,0.06)] text-[var(--semantic-warning)]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Warning</span>
      </Badge>
    );
  }
  return (
    <Badge className="border-[rgba(37,99,235,0.25)] bg-[rgba(37,99,235,0.06)] text-[var(--semantic-info)]">
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Info</span>
    </Badge>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  switch (status) {
    case "VERIFIED_STRUCTURAL":
      return (
        <Badge className="border-[var(--border-standard)] bg-[var(--bg-main)] text-[var(--text-primary)] font-mono text-[11px]">
          <ShieldCheck className="h-3 w-3 shrink-0 text-[var(--semantic-success)]" aria-hidden="true" />
          <span>Verified Structural</span>
        </Badge>
      );
    case "HEURISTIC":
      return (
        <Badge className="border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)] font-mono text-[11px]">
          <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Heuristic</span>
        </Badge>
      );
    case "AI_INFERRED":
      return (
        <Badge className="border-[var(--border-standard)] bg-[var(--bg-main)] text-[var(--text-primary)] font-mono text-[11px]">
          <Bot className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>AI Inferred</span>
        </Badge>
      );
    case "NOT_ASSESSED":
      return (
        <Badge className="border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-muted)] font-mono text-[11px]">
          <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Not Assessed</span>
        </Badge>
      );
  }
}

export function SourceBadge({ source }: { source: FindingSource }) {
  const label =
    source === "rule" ? "Rule Engine" : source === "hybrid" ? "Rule + AI" : "AI Engine";
  return <Badge>{label}</Badge>;
}

export function ReadinessBadge({ readiness }: { readiness: PublicationReadiness }) {
  if (readiness === "Review-ready") {
    return (
      <Badge className="border-[rgba(22,128,60,0.3)] bg-[rgba(22,128,60,0.06)] text-[var(--semantic-success)] px-2.5 py-1 text-xs font-medium">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Review-ready</span>
      </Badge>
    );
  }
  if (readiness === "Needs revision") {
    return (
      <Badge className="border-[rgba(180,83,9,0.3)] bg-[rgba(180,83,9,0.06)] text-[var(--semantic-warning)] px-2.5 py-1 text-xs font-medium">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Needs revision</span>
      </Badge>
    );
  }
  if (readiness === "Major revision required") {
    return (
      <Badge className="border-[rgba(220,38,38,0.3)] bg-[rgba(220,38,38,0.06)] text-[var(--semantic-critical)] px-2.5 py-1 text-xs font-medium">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Major revision required</span>
      </Badge>
    );
  }
  return (
    <Badge className="border-[var(--border-standard)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)] px-2.5 py-1 text-xs font-medium">
      <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Insufficient coverage</span>
    </Badge>
  );
}
