import type {
  CatalogProblem,
  ProblemDifficulty,
  ProblemFilters,
  ProblemPageResult,
  ProblemProvider,
  PublicLeetCodeActivityItem,
  PublicLeetCodeProfile,
} from "@/types/platform";

const LEETCODE_GRAPHQL_URL = "https://leetcode.com/graphql/";
const REQUEST_TIMEOUT_MS = 8_000;

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function normalizeDifficulty(val: unknown): ProblemDifficulty {
  if (val === "Easy" || val === "Medium" || val === "Hard") return val;
  return "Medium";
}

async function postLeetCodeGraphQL<T>(
  query: string,
  variables: Record<string, unknown>,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(LEETCODE_GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": BROWSER_USER_AGENT,
        Referer: "https://leetcode.com/problemset/",
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        ok: false,
        error: `LeetCode GraphQL returned HTTP ${res.status}.`,
      };
    }

    const json = (await res.json()) as {
      data?: T;
      errors?: { message?: string }[];
    };

    if (json.errors?.length && !json.data) {
      return {
        ok: false,
        error: json.errors[0]?.message ?? "LeetCode GraphQL returned an error.",
      };
    }

    if (!json.data) {
      return { ok: false, error: "Empty response from LeetCode provider." };
    }

    return { ok: true, data: json.data };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: "LeetCode request timed out after 8s." };
    }
    return {
      ok: false,
      error: "Unable to reach LeetCode public API.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export class LeetCodePublicProvider implements ProblemProvider {
  async searchProblems(filters: ProblemFilters): Promise<ProblemPageResult> {
    const limit = Math.min(100, Math.max(1, filters.limit ?? 50));
    const skip = Math.max(0, filters.skip ?? 0);

    const gqlFilters: Record<string, unknown> = {};
    if (filters.difficulty && filters.difficulty !== "All") {
      gqlFilters.difficulty = filters.difficulty.toUpperCase();
    }
    if (filters.query?.trim()) {
      gqlFilters.searchKeywords = filters.query.trim();
    }
    if (filters.tags && filters.tags.length > 0) {
      gqlFilters.tags = filters.tags;
    }

    const query = `
      query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
        problemsetQuestionList: questionList(
          categorySlug: $categorySlug
          limit: $limit
          skip: $skip
          filters: $filters
        ) {
          total: totalNum
          questions: data {
            acRate
            difficulty
            frontendQuestionId: questionFrontendId
            paidOnly: isPaidOnly
            title
            titleSlug
            topicTags {
              name
              slug
            }
          }
        }
      }
    `;

    const result = await postLeetCodeGraphQL<{
      problemsetQuestionList?: {
        total?: number;
        questions?: {
          acRate?: number;
          difficulty?: string;
          frontendQuestionId?: string;
          paidOnly?: boolean;
          title?: string;
          titleSlug?: string;
          topicTags?: { name?: string; slug?: string }[];
        }[];
      };
    }>(query, {
      categorySlug: "",
      limit,
      skip,
      filters: gqlFilters,
    });

    if (!result.ok) {
      return {
        ok: false,
        total: 0,
        problems: [],
        source: "unavailable",
        samplingNote: "Live LeetCode query failed; no fallback fabricated data used.",
        error: result.error,
      };
    }

    const list = result.data.problemsetQuestionList;
    const rawQuestions = list?.questions ?? [];
    const nowIso = new Date().toISOString();

    const mapped: CatalogProblem[] = rawQuestions
      .filter((q) => Boolean(q.title && q.titleSlug && q.frontendQuestionId))
      .filter((q) => (filters.excludePremium ? !q.paidOnly : true))
      .map((q) => ({
        external_id: String(q.frontendQuestionId),
        source: "leetcode",
        title: String(q.title),
        slug: String(q.titleSlug),
        difficulty: normalizeDifficulty(q.difficulty),
        topic_tags: (q.topicTags ?? [])
          .map((t) => t.name)
          .filter((name): name is string => Boolean(name)),
        acceptance_rate:
          typeof q.acRate === "number" ? Number(q.acRate.toFixed(2)) : null,
        external_url: `https://leetcode.com/problems/${q.titleSlug}/`,
        is_premium: Boolean(q.paidOnly),
        permitted_content: null,
        fetched_at: nowIso,
      }));

    return {
      ok: true,
      total: list?.total ?? mapped.length,
      problems: mapped,
      source: "leetcode_live",
      samplingNote: `Retrieved ${mapped.length} problem metadata records (offset ${skip}, total matching catalog ${list?.total ?? mapped.length}).`,
    };
  }

  async getProblem(slug: string): Promise<{
    ok: boolean;
    problem: CatalogProblem | null;
    error?: string;
  }> {
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug) {
      return { ok: false, problem: null, error: "Problem slug is required." };
    }

    const query = `
      query questionMetadata($titleSlug: String!) {
        question(titleSlug: $titleSlug) {
          questionFrontendId
          title
          titleSlug
          difficulty
          isPaidOnly
          stats
          topicTags {
            name
            slug
          }
        }
      }
    `;

    const result = await postLeetCodeGraphQL<{
      question?: {
        questionFrontendId?: string;
        title?: string;
        titleSlug?: string;
        difficulty?: string;
        isPaidOnly?: boolean;
        stats?: string;
        topicTags?: { name?: string; slug?: string }[];
      } | null;
    }>(query, { titleSlug: cleanSlug });

    if (!result.ok) {
      return { ok: false, problem: null, error: result.error };
    }

    const q = result.data.question;
    if (!q || !q.titleSlug || !q.title) {
      return {
        ok: false,
        problem: null,
        error: `Problem "${cleanSlug}" was not found on LeetCode.`,
      };
    }

    let acRate: number | null = null;
    if (q.stats) {
      try {
        const parsedStats = JSON.parse(q.stats) as { acRate?: string };
        if (parsedStats.acRate) {
          const num = Number.parseFloat(parsedStats.acRate.replace("%", ""));
          if (Number.isFinite(num)) acRate = Number(num.toFixed(2));
        }
      } catch {
        // Ignore unparseable stats string
      }
    }

    return {
      ok: true,
      problem: {
        external_id: String(q.questionFrontendId ?? cleanSlug),
        source: "leetcode",
        title: q.title,
        slug: q.titleSlug,
        difficulty: normalizeDifficulty(q.difficulty),
        topic_tags: (q.topicTags ?? [])
          .map((t) => t.name)
          .filter((name): name is string => Boolean(name)),
        acceptance_rate: acRate,
        external_url: `https://leetcode.com/problems/${q.titleSlug}/`,
        is_premium: Boolean(q.isPaidOnly),
        permitted_content: null, // Do not redistribute full copyrighted statements
        fetched_at: new Date().toISOString(),
      },
    };
  }

  async getPublicProfile(username: string): Promise<{
    ok: boolean;
    profile: PublicLeetCodeProfile | null;
    error?: string;
  }> {
    const cleanUser = username.trim();
    if (!cleanUser) {
      return { ok: false, profile: null, error: "Username is required." };
    }

    const query = `
      query getUserProfileData($username: String!) {
        matchedUser(username: $username) {
          username
          submitStatsGlobal {
            acSubmissionNum {
              difficulty
              count
              submissions
            }
          }
          tagProblemCounts {
            advanced {
              tagName
              tagSlug
              problemsSolved
            }
            intermediate {
              tagName
              tagSlug
              problemsSolved
            }
            fundamental {
              tagName
              tagSlug
              problemsSolved
            }
          }
        }
        userContestRanking(username: $username) {
          attendedContestsCount
          rating
          globalRanking
          topPercentage
          badge {
            name
          }
        }
      }
    `;

    const result = await postLeetCodeGraphQL<{
      matchedUser?: {
        username?: string;
        submitStatsGlobal?: {
          acSubmissionNum?: { difficulty?: string; count?: number }[];
        };
        tagProblemCounts?: {
          advanced?: { tagName?: string; tagSlug?: string; problemsSolved?: number }[];
          intermediate?: { tagName?: string; tagSlug?: string; problemsSolved?: number }[];
          fundamental?: { tagName?: string; tagSlug?: string; problemsSolved?: number }[];
        };
      } | null;
      userContestRanking?: {
        attendedContestsCount?: number;
        rating?: number;
        globalRanking?: number;
        topPercentage?: number;
        badge?: { name?: string } | null;
      } | null;
    }>(query, { username: cleanUser });

    if (!result.ok) {
      return { ok: false, profile: null, error: result.error };
    }

    const user = result.data.matchedUser;
    if (!user) {
      return {
        ok: false,
        profile: null,
        error: `Public LeetCode user "${cleanUser}" was not found.`,
      };
    }

    const acNums = user.submitStatsGlobal?.acSubmissionNum ?? [];
    const findCount = (diff: string) =>
      acNums.find((x) => x.difficulty === diff)?.count ?? 0;

    const allTags = [
      ...(user.tagProblemCounts?.fundamental ?? []),
      ...(user.tagProblemCounts?.intermediate ?? []),
      ...(user.tagProblemCounts?.advanced ?? []),
    ]
      .filter((t) => Boolean(t.tagName && t.tagSlug && (t.problemsSolved ?? 0) > 0))
      .map((t) => ({
        tagName: String(t.tagName),
        tagSlug: String(t.tagSlug),
        problemsSolved: Number(t.problemsSolved ?? 0),
      }))
      .sort((a, b) => b.problemsSolved - a.problemsSolved);

    const ranking = result.data.userContestRanking;

    return {
      ok: true,
      profile: {
        username: user.username ?? cleanUser,
        totalSolved: findCount("All"),
        easySolved: findCount("Easy"),
        mediumSolved: findCount("Medium"),
        hardSolved: findCount("Hard"),
        topicCounts: allTags,
        contestStats: ranking
          ? {
              attendedContestsCount: ranking.attendedContestsCount ?? 0,
              rating:
                typeof ranking.rating === "number"
                  ? Math.round(ranking.rating)
                  : null,
              globalRanking: ranking.globalRanking ?? null,
              topPercentage:
                typeof ranking.topPercentage === "number"
                  ? Number(ranking.topPercentage.toFixed(2))
                  : null,
              badgeName: ranking.badge?.name ?? null,
            }
          : null,
        capabilities: {
          supportsFailedSubmissions: false,
          supportsSolveDurations: false,
          supportsSourceCode: false,
          note: "Public LeetCode endpoints expose aggregate solved counts, topic counts, and up to 20 recent accepted submissions. Failed submissions, solve durations, and source code are unavailable via public endpoints.",
        },
      },
    };
  }

  async getAvailableActivity(username: string): Promise<{
    ok: boolean;
    items: PublicLeetCodeActivityItem[];
    error?: string;
  }> {
    const cleanUser = username.trim();
    if (!cleanUser) {
      return { ok: false, items: [], error: "Username is required." };
    }

    const query = `
      query recentAcSubmissions($username: String!, $limit: Int!) {
        recentAcSubmissionList(username: $username, limit: $limit) {
          id
          title
          titleSlug
          timestamp
        }
      }
    `;

    const result = await postLeetCodeGraphQL<{
      recentAcSubmissionList?: {
        id?: string;
        title?: string;
        titleSlug?: string;
        timestamp?: string;
      }[];
    }>(query, { username: cleanUser, limit: 20 });

    if (!result.ok) {
      return { ok: false, items: [], error: result.error };
    }

    const items: PublicLeetCodeActivityItem[] = (
      result.data.recentAcSubmissionList ?? []
    )
      .filter((item) => Boolean(item.id && item.title && item.titleSlug))
      .map((item) => ({
        id: String(item.id),
        title: String(item.title),
        titleSlug: String(item.titleSlug),
        timestamp: item.timestamp
          ? new Date(Number(item.timestamp) * 1000).toISOString()
          : new Date().toISOString(),
      }));

    return { ok: true, items };
  }
}

export const leetCodeProvider = new LeetCodePublicProvider();
