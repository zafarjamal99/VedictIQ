import type { AuditReport, ProblemInput, SampleCase } from "@/types/audit";

export function formatReportSummaryMarkdown(report: AuditReport): string {
  const lines: string[] = [
    `# VerdictIQ Audit Report — ${report.problemTitle}`,
    `- **Audit ID:** ${report.auditId}`,
    `- **Timestamp:** ${report.timestamp}`,
    `- **Mode:** ${report.providerStatus.executedMode === "ai_plus_deterministic" ? `AI + Deterministic (${report.providerStatus.model})` : "Deterministic Only"}`,
    `- **Overall Score:** ${report.overallScore !== null ? `${report.overallScore}/100${report.isPartialScore ? " (Partial)" : ""}` : "Unavailable"}`,
    `- **Assessment Coverage:** ${report.assessmentCoveragePercent}% rubric weight (${report.auditDepthPercent}% effective depth)`,
    `- **Publication Readiness:** ${report.publicationReadiness}`,
    `- **Estimated Difficulty:** ${report.difficulty.available ? report.difficulty.bandLabel : "Unavailable"}`,
    `- **Severity Counts:** ${report.severityCounts.critical} Critical, ${report.severityCounts.warning} Warning, ${report.severityCounts.info} Info`,
    "",
    "## Category Breakdown",
    ...report.categoryAssessments.map(
      (c) =>
        `- **${c.label} (${Math.round(c.weight * 100)}%):** ${c.assessed && c.score !== null ? `${c.score}/100` : "Not Assessed"} — ${c.summary}`,
    ),
    "",
    "## Findings",
    ...(report.findings.length > 0
      ? report.findings.map(
          (f, i) =>
            `${i + 1}. **[${f.severity.toUpperCase()} | ${f.verification}] ${f.title}** (${f.section})\n   - Evidence: ${f.evidence}\n   - Fix: ${f.recommendation}`,
        )
      : ["- No issues flagged."]),
    "",
    "## Limitations",
    ...report.limitations.map((l) => `- ${l}`),
  ];

  return lines.join("\n");
}

export function exportReportAsJson(report: AuditReport): boolean {
  try {
    const slug = report.problemTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "verdictiq-audit";
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slug}-${report.auditId}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export function parseImportedProblemData(raw: string): Partial<ProblemInput> {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Import input is empty.");
  }

  // Try JSON import first
  if (trimmed.startsWith("{")) {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    const source =
      obj.problem && typeof obj.problem === "object"
        ? (obj.problem as Record<string, unknown>)
        : obj;

    const samples: SampleCase[] = Array.isArray(source.samples)
      ? source.samples
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
          .slice(0, 20)
          .map((s, idx) => ({
            id: `imported-${idx + 1}`,
            input: typeof s.input === "string" ? s.input : "",
            output: typeof s.output === "string" ? s.output : "",
            explanation: typeof s.explanation === "string" ? s.explanation : "",
          }))
      : [];

    return {
      title: typeof source.title === "string" ? source.title : undefined,
      description: typeof source.description === "string" ? source.description : undefined,
      statement: typeof source.statement === "string" ? source.statement : undefined,
      inputFormat: typeof source.inputFormat === "string" ? source.inputFormat : undefined,
      outputFormat: typeof source.outputFormat === "string" ? source.outputFormat : undefined,
      constraints: typeof source.constraints === "string" ? source.constraints : undefined,
      timeLimitMs: typeof source.timeLimitMs === "number" ? source.timeLimitMs : undefined,
      memoryLimitMB: typeof source.memoryLimitMB === "number" ? source.memoryLimitMB : undefined,
      intendedDifficulty:
        typeof source.intendedDifficulty === "number" ? source.intendedDifficulty : undefined,
      intendedAlgorithm:
        typeof source.intendedAlgorithm === "string" ? source.intendedAlgorithm : undefined,
      tags: Array.isArray(source.tags)
        ? source.tags.filter((t): t is string => typeof t === "string").slice(0, 12)
        : undefined,
      language:
        source.language === "cpp" ||
        source.language === "python" ||
        source.language === "java" ||
        source.language === "javascript" ||
        source.language === "rust" ||
        source.language === "other"
          ? source.language
          : undefined,
      referenceSolution:
        typeof source.referenceSolution === "string" ? source.referenceSolution : undefined,
      timeComplexity:
        typeof source.timeComplexity === "string" ? source.timeComplexity : undefined,
      spaceComplexity:
        typeof source.spaceComplexity === "string" ? source.spaceComplexity : undefined,
      editorial: typeof source.editorial === "string" ? source.editorial : undefined,
      testStrategy: typeof source.testStrategy === "string" ? source.testStrategy : undefined,
      samples: samples.length > 0 ? samples : undefined,
    };
  }

  // Fallback structured Markdown / text parser
  const sections: Record<string, string> = {};
  const lines = trimmed.split(/\r?\n/);
  let currentKey = "statement";
  let titleFromH1 = "";

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1 && !titleFromH1) {
      titleFromH1 = h1[1].trim();
      continue;
    }
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      currentKey = h2[1].trim().toLowerCase();
      if (!sections[currentKey]) sections[currentKey] = "";
      continue;
    }
    sections[currentKey] = sections[currentKey]
      ? `${sections[currentKey]}\n${line}`
      : line;
  }

  return {
    title: titleFromH1 || undefined,
    statement: (sections["statement"] ?? sections["problem statement"] ?? trimmed).trim(),
    inputFormat: (sections["input"] ?? sections["input format"] ?? "").trim() || undefined,
    outputFormat: (sections["output"] ?? sections["output format"] ?? "").trim() || undefined,
    constraints: (sections["constraints"] ?? "").trim() || undefined,
    editorial: (sections["editorial"] ?? "").trim() || undefined,
    testStrategy: (sections["test strategy"] ?? sections["tests"] ?? "").trim() || undefined,
  };
}
