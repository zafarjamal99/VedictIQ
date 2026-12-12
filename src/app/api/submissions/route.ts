import { NextResponse } from "next/server";
import { z } from "zod";
import { runPostPracticeForensics } from "@/lib/forensics/analyzer";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const submissionSchema = z.object({
  problemId: z.string().uuid(),
  practiceSessionId: z.string().uuid().nullable().optional(),
  verdict: z.enum([
    "Accepted",
    "Wrong Answer",
    "Time Limit Exceeded",
    "Memory Limit Exceeded",
    "Runtime Error",
    "Compilation Error",
    "Not completed",
  ]),
  language: z
    .enum(["cpp", "python", "java", "javascript", "rust", "other"])
    .default("cpp"),
  sourceCode: z.string().max(35_000).optional(),
  runForensics: z.boolean().optional().default(false),
  includeAI: z.boolean().optional().default(false),
  activeDurationSeconds: z.number().int().min(0).max(86_400).optional(),
});

export async function POST(request: Request) {
  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 },
    );
  }
  if (!supabase || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = submissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid submission payload" },
      { status: 400 },
    );
  }

  const { data: problem } = await supabase
    .from("problems")
    .select("id, title")
    .eq("id", parsed.data.problemId)
    .maybeSingle();

  if (!problem) {
    return NextResponse.json({ error: "Problem not found" }, { status: 404 });
  }

  // Record submission strictly as self-reported
  const { data: submission, error: subErr } = await supabase
    .from("submissions")
    .insert({
      user_id: user.id,
      problem_id: parsed.data.problemId,
      practice_session_id: parsed.data.practiceSessionId ?? null,
      verdict: parsed.data.verdict,
      verdict_source: "self_reported",
      source_code: parsed.data.sourceCode?.trim() || null,
      data_source: "verdictiq_practice",
      verification_status: "SELF_REPORTED",
    })
    .select("*")
    .single();

  if (subErr || !submission) {
    return NextResponse.json(
      { error: "Failed to save submission record." },
      { status: 500 },
    );
  }

  if (parsed.data.practiceSessionId && parsed.data.verdict === "Accepted") {
    await supabase
      .from("practice_sessions")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        ...(parsed.data.activeDurationSeconds !== undefined
          ? { active_duration_seconds: parsed.data.activeDurationSeconds }
          : {}),
      })
      .eq("id", parsed.data.practiceSessionId)
      .eq("user_id", user.id);
  }

  let forensicsResult: Awaited<ReturnType<typeof runPostPracticeForensics>> | null =
    null;

  if (parsed.data.runForensics && parsed.data.sourceCode?.trim()) {
    forensicsResult = await runPostPracticeForensics({
      sourceCode: parsed.data.sourceCode,
      language: parsed.data.language,
      verdict: parsed.data.verdict,
      problemTitle: problem.title as string,
      includeAI: parsed.data.includeAI,
    });

    if (forensicsResult.findings.length > 0) {
      await supabase.from("mistake_records").insert(
        forensicsResult.findings.map((f) => ({
          user_id: user.id,
          submission_id: submission.id,
          mistake_category: f.mistakeCategory,
          supporting_evidence: f.supportingEvidence,
          confidence: f.confidence,
          analysis_source: f.analysisSource,
          explanation: f.explanation,
          suggested_improvement: f.suggestedImprovement,
        })),
      );
    }
  }

  await supabase.from("user_activity").insert({
    user_id: user.id,
    activity_type: "submission_logged",
    related_entity_id: submission.id,
    metadata: {
      problem_id: parsed.data.problemId,
      verdict: parsed.data.verdict,
      verdict_source: "self_reported",
    },
  });

  return NextResponse.json({
    ok: true,
    submission,
    forensics: forensicsResult,
  });
}
