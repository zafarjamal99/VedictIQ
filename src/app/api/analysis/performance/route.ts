import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loadUserAnalyticsSnapshot } from "@/lib/db/queries";
import { stableHash } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 30;

const performanceInsightSchema = z.object({
  summary: z.string().min(10).max(600),
  insights: z
    .array(
      z.object({
        area: z.string().min(2).max(80),
        observation: z.string().min(10).max(400),
        supportingEvidence: z.string().min(5).max(300),
        nextAction: z.string().min(5).max(300),
      }),
    )
    .max(5),
});

type PerformanceInsightResult = z.infer<typeof performanceInsightSchema>;

const analysisCache = new Map<
  string,
  { storedAt: number; data: PerformanceInsightResult; model: string }
>();

export async function POST() {
  const snapshot = await loadUserAnalyticsSnapshot();
  if (!snapshot.configured) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 },
    );
  }
  if (!snapshot.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { overview, byDifficulty, byTopic, mistakesByVerdict, mistakesByCategory } =
    snapshot.analytics;

  if (overview.totalRecordedSubmissions === 0 && overview.uniqueProblemsAttempted === 0) {
    return NextResponse.json(
      {
        error:
          "Insufficient user records: complete at least one practice session or sync public LeetCode activity before requesting performance analysis.",
      },
      { status: 400 },
    );
  }

  const aggregatedPayload = {
    overview,
    byDifficulty,
    topTopics: byTopic.slice(0, 12),
    mistakesByVerdict,
    mistakesByCategory,
  };

  const cacheKey = stableHash(aggregatedPayload);
  const cached = analysisCache.get(cacheKey);
  if (cached && Date.now() - cached.storedAt < 10 * 60 * 1000) {
    return NextResponse.json({
      ok: true,
      cached: true,
      model: cached.model,
      analysis: cached.data,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Deterministic analytics remain fully available.",
      },
      { status: 503 },
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 20_000 } });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const schema = z.toJSONSchema(performanceInsightSchema) as Record<
      string,
      unknown
    >;
    delete schema.$schema;

    const response = await ai.models.generateContent({
      model,
      contents: `Interpret these aggregated competitive programming performance analytics.
Rules:
- Every observation MUST cite exact numbers from the JSON payload below.
- Do NOT invent submission counts, mistake frequencies, or solve durations.
- If a metric is null or insufficient_data, explicitly state it is unavailable.

Aggregated Analytics:
${JSON.stringify(aggregatedPayload, null, 2)}`,
      config: {
        systemInstruction:
          "You are an analytical competitive programming coach interpreting verified aggregate metrics. Never fabricate counts or evidence. Return only JSON matching the schema.",
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        temperature: 0.2,
        maxOutputTokens: 1536,
        abortSignal: controller.signal,
      },
    });

    const parsed = performanceInsightSchema.safeParse(
      JSON.parse((response.text ?? "").trim()),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "AI returned malformed performance analysis JSON." },
        { status: 502 },
      );
    }

    analysisCache.set(cacheKey, {
      storedAt: Date.now(),
      data: parsed.data,
      model,
    });

    return NextResponse.json({
      ok: true,
      cached: false,
      model,
      analysis: parsed.data,
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "AI performance interpretation is temporarily unavailable; deterministic metrics remain accurate.",
      },
      { status: 503 },
    );
  } finally {
    clearTimeout(timer);
  }
}
