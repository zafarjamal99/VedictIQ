import { NextResponse } from "next/server";
import { runAuditOrchestrator } from "@/lib/audit/orchestrator";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import {
  auditRequestSchema,
  MAX_AUDIT_REQUEST_BYTES,
} from "@/lib/validation/schemas";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_AUDIT_REQUEST_BYTES) {
      return NextResponse.json(
        {
          error: "Payload too large",
          message: `Request exceeds the maximum allowed payload size of ${MAX_AUDIT_REQUEST_BYTES} bytes.`,
        },
        { status: 413 },
      );
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_AUDIT_REQUEST_BYTES) {
      return NextResponse.json(
        {
          error: "Payload too large",
          message: `Request exceeds the maximum allowed payload size of ${MAX_AUDIT_REQUEST_BYTES} bytes.`,
        },
        { status: 413 },
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        {
          error: "Invalid JSON",
          message: "Request body must be valid JSON.",
        },
        { status: 400 },
      );
    }

    const parsed = auditRequestSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          message: "Submitted problem audit payload failed schema validation.",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const accessToken = request.headers.get("x-verdictiq-access-token");
    const report = await runAuditOrchestrator({
      problem: parsed.data.problem,
      mode: parsed.data.mode,
      bypassCache: parsed.data.bypassCache,
      accessToken,
    });

    // Persist audit report & findings to Supabase when authenticated
    try {
      const { supabase, user } = await getAuthenticatedUser();
      if (supabase && user) {
        const { data: savedReport } = await supabase
          .from("audit_reports")
          .insert({
            user_id: user.id,
            problem_title: report.problemTitle,
            authorized_problem_input: parsed.data.problem,
            audit_mode: report.auditMode,
            overall_score: report.overallScore,
            difficulty_estimate: report.difficulty,
            assessment_coverage: report.assessmentCoveragePercent,
            publication_readiness: report.publicationReadiness,
            structured_report: report,
            model_identifier: report.providerStatus.model,
            rubric_version: report.rubricVersion,
          })
          .select("id")
          .single();

        if (savedReport?.id && report.findings.length > 0) {
          await supabase.from("audit_findings").insert(
            report.findings.map((f) => ({
              audit_report_id: savedReport.id,
              category: f.category,
              severity: f.severity,
              title: f.title,
              evidence: f.evidence,
              explanation: f.explanation,
              recommendation: f.recommendation,
              detection_source: f.source,
              verification_status: f.verification,
              confidence: f.confidence,
            })),
          );
        }

        if (savedReport?.id) {
          await supabase.from("user_activity").insert({
            user_id: user.id,
            activity_type: "problem_audited",
            related_entity_id: savedReport.id,
            metadata: {
              title: report.problemTitle,
              score: report.overallScore,
              mode: report.auditMode,
            },
          });
        }
      }
    } catch {
      // Do not fail audit response if optional persistence encounters an issue
    }

    return NextResponse.json(report, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: "Audit failed",
        message: "An unexpected server error occurred while executing the audit.",
      },
      { status: 500 },
    );
  }
}
