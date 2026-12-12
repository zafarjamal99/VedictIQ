import { DEMO_PROBLEMS } from "@/lib/demo-data";
import { stableHash } from "@/lib/utils";
import type {
  AuditHistoryEntry,
  AuditMode,
  AuditReport,
  ProblemInput,
} from "@/types/audit";

const STORAGE_SCHEMA_VERSION = 1;

const KEYS = {
  draft: "verdictiq_v1_draft",
  history: "verdictiq_v1_history",
  prefs: "verdictiq_v2_prefs",
  cache: "verdictiq_v1_report_cache",
  activeReportId: "verdictiq_v1_active_report_id",
} as const;

export interface UserPreferences {
  schemaVersion: number;
  theme: "dark" | "light";
  sidebarCollapsed: boolean;
  preferredMode: AuditMode;
}

interface StoredDraftEnvelope {
  schemaVersion: number;
  updatedAt: string;
  problem: ProblemInput;
}

interface StoredHistoryEnvelope {
  schemaVersion: number;
  entries: AuditHistoryEntry[];
}

interface StoredCacheEnvelope {
  schemaVersion: number;
  items: Record<string, { cachedAt: string; report: AuditReport }>;
}

export const DEFAULT_EMPTY_PROBLEM: ProblemInput = {
  title: "",
  description: "",
  statement: "",
  inputFormat: "",
  outputFormat: "",
  constraints: "",
  timeLimitMs: 2000,
  memoryLimitMB: 256,
  intendedDifficulty: null,
  intendedAlgorithm: "",
  tags: [],
  language: "cpp",
  referenceSolution: "",
  timeComplexity: "",
  spaceComplexity: "",
  editorial: "",
  testStrategy: "",
  samples: [{ id: "sample-1", input: "", output: "", explanation: "" }],
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  schemaVersion: STORAGE_SCHEMA_VERSION,
  theme: "light",
  sidebarCollapsed: false,
  preferredMode: "full",
};

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadDraftProblem(): {
  problem: ProblemInput;
  recoveredFromCorruption: boolean;
} {
  if (!isBrowser()) {
    return { problem: DEMO_PROBLEMS[1].problem, recoveredFromCorruption: false };
  }
  const raw = window.localStorage.getItem(KEYS.draft);
  if (!raw) {
    return { problem: DEMO_PROBLEMS[1].problem, recoveredFromCorruption: false };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredDraftEnvelope>;
    if (
      parsed &&
      parsed.schemaVersion === STORAGE_SCHEMA_VERSION &&
      parsed.problem &&
      typeof parsed.problem.title === "string" &&
      Array.isArray(parsed.problem.samples)
    ) {
      return { problem: parsed.problem, recoveredFromCorruption: false };
    }
    window.localStorage.removeItem(KEYS.draft);
    return { problem: DEFAULT_EMPTY_PROBLEM, recoveredFromCorruption: true };
  } catch {
    window.localStorage.removeItem(KEYS.draft);
    return { problem: DEFAULT_EMPTY_PROBLEM, recoveredFromCorruption: true };
  }
}

export function saveDraftProblem(problem: ProblemInput): void {
  if (!isBrowser()) return;
  try {
    const envelope: StoredDraftEnvelope = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      problem,
    };
    window.localStorage.setItem(KEYS.draft, JSON.stringify(envelope));
  } catch {
    // Ignore quota exceeded silently for draft persistence
  }
}

export function clearDraftProblem(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(KEYS.draft);
}

export function loadAuditHistory(): {
  entries: AuditHistoryEntry[];
  recoveredFromCorruption: boolean;
} {
  if (!isBrowser()) return { entries: [], recoveredFromCorruption: false };
  const raw = window.localStorage.getItem(KEYS.history);
  if (!raw) return { entries: [], recoveredFromCorruption: false };

  try {
    const parsed = JSON.parse(raw) as Partial<StoredHistoryEnvelope>;
    if (
      parsed &&
      parsed.schemaVersion === STORAGE_SCHEMA_VERSION &&
      Array.isArray(parsed.entries)
    ) {
      const validEntries = parsed.entries.filter(
        (e) =>
          e &&
          e.report &&
          typeof e.report.auditId === "string" &&
          e.problemSnapshot &&
          typeof e.problemSnapshot.title === "string",
      );
      return { entries: validEntries, recoveredFromCorruption: false };
    }
    window.localStorage.removeItem(KEYS.history);
    return { entries: [], recoveredFromCorruption: true };
  } catch {
    window.localStorage.removeItem(KEYS.history);
    return { entries: [], recoveredFromCorruption: true };
  }
}

export function saveAuditToHistory(
  report: AuditReport,
  problemSnapshot: ProblemInput,
): AuditHistoryEntry[] {
  const { entries } = loadAuditHistory();
  const next: AuditHistoryEntry[] = [
    { report, problemSnapshot },
    ...entries.filter((e) => e.report.auditId !== report.auditId),
  ].slice(0, 40);

  if (isBrowser()) {
    try {
      const envelope: StoredHistoryEnvelope = {
        schemaVersion: STORAGE_SCHEMA_VERSION,
        entries: next,
      };
      window.localStorage.setItem(KEYS.history, JSON.stringify(envelope));
      window.localStorage.setItem(KEYS.activeReportId, report.auditId);
    } catch {
      // Ignore quota exceeded
    }
  }
  return next;
}

export function deleteAuditFromHistory(auditId: string): AuditHistoryEntry[] {
  const { entries } = loadAuditHistory();
  const next = entries.filter((e) => e.report.auditId !== auditId);
  if (isBrowser()) {
    try {
      const envelope: StoredHistoryEnvelope = {
        schemaVersion: STORAGE_SCHEMA_VERSION,
        entries: next,
      };
      window.localStorage.setItem(KEYS.history, JSON.stringify(envelope));
    } catch {
      // Ignore
    }
  }
  return next;
}

export function getActiveReportId(): string | null {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(KEYS.activeReportId);
}

export function setActiveReportId(auditId: string): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(KEYS.activeReportId, auditId);
}

export function computeClientCacheKey(
  problem: ProblemInput,
  mode: AuditMode,
  rubricVersion: string,
  configuredModel: string | null,
): string {
  return stableHash({
    problem,
    mode,
    rubricVersion,
    model: mode === "quick" ? "deterministic" : configuredModel || "default",
  });
}

export function getCachedAuditReport(cacheKey: string): AuditReport | null {
  if (!isBrowser()) return null;
  const raw = window.localStorage.getItem(KEYS.cache);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredCacheEnvelope>;
    if (parsed.schemaVersion !== STORAGE_SCHEMA_VERSION || !parsed.items) {
      window.localStorage.removeItem(KEYS.cache);
      return null;
    }
    const item = parsed.items[cacheKey];
    if (!item || !item.report) return null;
    return item.report;
  } catch {
    window.localStorage.removeItem(KEYS.cache);
    return null;
  }
}

export function setCachedAuditReport(cacheKey: string, report: AuditReport): void {
  if (!isBrowser()) return;
  // Only cache clean deterministic runs or ok AI runs (never cache transient outage failures)
  if (report.auditMode === "full" && report.providerStatus.status !== "ok") {
    return;
  }
  try {
    const raw = window.localStorage.getItem(KEYS.cache);
    let items: Record<string, { cachedAt: string; report: AuditReport }> = {};
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredCacheEnvelope>;
      if (parsed.schemaVersion === STORAGE_SCHEMA_VERSION && parsed.items) {
        items = parsed.items;
      }
    }
    const entries = Object.entries(items).slice(-12);
    const nextItems = Object.fromEntries(entries);
    nextItems[cacheKey] = { cachedAt: new Date().toISOString(), report };
    const envelope: StoredCacheEnvelope = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      items: nextItems,
    };
    window.localStorage.setItem(KEYS.cache, JSON.stringify(envelope));
  } catch {
    // Ignore quota exceeded
  }
}

export function loadPreferences(): UserPreferences {
  if (!isBrowser()) return DEFAULT_PREFERENCES;
  const raw = window.localStorage.getItem(KEYS.prefs);
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    if (parsed && parsed.schemaVersion === STORAGE_SCHEMA_VERSION) {
      return {
        schemaVersion: STORAGE_SCHEMA_VERSION,
        theme: parsed.theme === "dark" ? "dark" : "light",
        sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
        preferredMode: parsed.preferredMode === "quick" ? "quick" : "full",
      };
    }
    return DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.prefs, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function getSessionAccessToken(): string {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return "";
  }
  return window.sessionStorage.getItem("verdictiq_access_token") ?? "";
}

export function setSessionAccessToken(token: string): void {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return;
  }
  if (!token.trim()) {
    window.sessionStorage.removeItem("verdictiq_access_token");
  } else {
    window.sessionStorage.setItem("verdictiq_access_token", token.trim());
  }
}
