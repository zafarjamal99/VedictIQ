import { z } from "zod";

export const MAX_AUDIT_REQUEST_BYTES = 250_000;

export const programmingLanguageSchema = z.enum([
  "cpp",
  "python",
  "java",
  "javascript",
  "rust",
  "other",
]);

export const auditModeSchema = z.enum(["full", "quick"]);

export const sampleCaseSchema = z.object({
  id: z.string().max(64).optional(),
  input: z.string().max(10_000, "Sample input must be at most 10,000 characters"),
  output: z.string().max(10_000, "Sample output must be at most 10,000 characters"),
  explanation: z
    .string()
    .max(5_000, "Sample explanation must be at most 5,000 characters")
    .default(""),
});

export const problemInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Problem title must be at least 2 characters")
    .max(200, "Problem title must be at most 200 characters"),
  description: z
    .string()
    .max(1_000, "Summary description must be at most 1,000 characters")
    .optional()
    .default(""),
  statement: z
    .string()
    .max(25_000, "Problem statement must be at most 25,000 characters")
    .default(""),
  inputFormat: z
    .string()
    .max(8_000, "Input format must be at most 8,000 characters")
    .default(""),
  outputFormat: z
    .string()
    .max(8_000, "Output format must be at most 8,000 characters")
    .default(""),
  constraints: z
    .string()
    .max(8_000, "Constraints must be at most 8,000 characters")
    .default(""),
  timeLimitMs: z
    .number()
    .int("Time limit must be an integer in milliseconds")
    .min(100, "Time limit must be at least 100 ms")
    .max(60_000, "Time limit must not exceed 60,000 ms"),
  memoryLimitMB: z
    .number()
    .int("Memory limit must be an integer in MB")
    .min(16, "Memory limit must be at least 16 MB")
    .max(4_096, "Memory limit must not exceed 4,096 MB"),
  intendedDifficulty: z
    .number()
    .int("Intended difficulty must be an integer rating")
    .min(400, "Intended difficulty must be at least 400")
    .max(3_500, "Intended difficulty must not exceed 3500")
    .nullable()
    .optional(),
  intendedAlgorithm: z
    .string()
    .max(2_000, "Intended algorithm must be at most 2,000 characters")
    .default(""),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(12, "Up to 12 tags are allowed")
    .optional()
    .default([]),
  language: programmingLanguageSchema.default("cpp"),
  referenceSolution: z
    .string()
    .max(35_000, "Reference solution must be at most 35,000 characters")
    .default(""),
  timeComplexity: z
    .string()
    .max(120, "Declared time complexity must be at most 120 characters")
    .default(""),
  spaceComplexity: z
    .string()
    .max(120, "Declared space complexity must be at most 120 characters")
    .default(""),
  editorial: z
    .string()
    .max(25_000, "Editorial must be at most 25,000 characters")
    .default(""),
  testStrategy: z
    .string()
    .max(12_000, "Test strategy must be at most 12,000 characters")
    .default(""),
  samples: z
    .array(sampleCaseSchema)
    .max(20, "At most 20 sample test cases are supported")
    .default([]),
  demoId: z.string().max(64).optional(),
});

export const auditRequestSchema = z.object({
  problem: problemInputSchema,
  mode: auditModeSchema.default("full"),
  bypassCache: z.boolean().optional().default(false),
});

export const findingCategorySchema = z.enum([
  "statement",
  "constraints",
  "complexity",
  "samples",
  "editorial",
  "test_coverage",
  "edge_cases",
  "unintended_solution",
  "cross_section",
]);

export const findingSeveritySchema = z.enum(["critical", "warning", "info"]);

export const workspaceSectionSchema = z.enum([
  "overview",
  "statement",
  "io_format",
  "constraints",
  "samples",
  "approach",
  "solution",
  "editorial",
  "test_strategy",
]);

export const confidenceLevelSchema = z.enum(["high", "medium", "low"]);

export const aiDifficultyFactorSchema = z.object({
  score: z.number().min(0).max(100),
  explanation: z.string().min(1).max(400),
});

export const aiAuditOutputSchema = z.object({
  findings: z
    .array(
      z.object({
        category: findingCategorySchema,
        severity: findingSeveritySchema,
        title: z.string().min(3).max(160),
        section: workspaceSectionSchema,
        evidence: z.string().min(1).max(600),
        explanation: z.string().min(5).max(1200),
        impact: z.string().min(5).max(600),
        recommendation: z.string().min(5).max(800),
        confidence: confidenceLevelSchema,
      }),
    )
    .max(25),
  difficulty: z.object({
    estimatedMinRating: z.number().int().min(400).max(3500),
    estimatedMaxRating: z.number().int().min(400).max(3500),
    confidence: confidenceLevelSchema,
    reasoning: z.string().min(10).max(1200),
    factors: z.object({
      algorithmicKnowledge: aiDifficultyFactorSchema,
      reasoningComplexity: aiDifficultyFactorSchema,
      implementationComplexity: aiDifficultyFactorSchema,
      edgeCaseSensitivity: aiDifficultyFactorSchema,
      optimizationRequirements: aiDifficultyFactorSchema,
    }),
  }),
  positiveFindings: z
    .array(
      z.object({
        category: findingCategorySchema,
        title: z.string().min(3).max(140),
        evidence: z.string().min(2).max(400),
      }),
    )
    .max(10),
  edgeCaseRecommendations: z
    .array(
      z.object({
        title: z.string().min(3).max(140),
        category: z.string().min(2).max(60),
        rationale: z.string().min(5).max(500),
        suggestedInputPattern: z.string().min(1).max(400),
        priority: z.enum(["high", "medium", "low"]),
      }),
    )
    .max(12),
  unassessedAreas: z.array(z.string().min(3).max(300)).max(10),
});

export type AIAuditOutput = z.infer<typeof aiAuditOutputSchema>;
export type AuditRequestPayload = z.infer<typeof auditRequestSchema>;
