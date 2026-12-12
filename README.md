# VerdictIQ

**Precision before publication.**

VerdictIQ is a full-stack competitive programming quality-assurance, difficulty calibration, editorial auditing, and personalized practice intelligence platform.

> VerdictIQ strengthens competitive programming without enabling cheating: it never provides live contest solutions, never scrapes hidden tests or premium content, never asks for LeetCode passwords/cookies, and never compiles or executes untrusted source code on the server.

---

## Core Architecture

1. **Pre-Publication Problem Auditor (`/workspace`, `/reports`, `/methodology`):**
   - Independent deterministic rule engine (`src/lib/audit/rule-engine.ts`, `complexity.ts`)
   - Single-call schema-constrained Google Gemini integration (`@google/genai`, `gemini-3.8-flash`) with graceful deterministic fallback
   - Weighted 6-category scoring rubric (`scoring.ts`), 5-factor difficulty heuristic (`difficulty.ts`), and before-vs-after comparisons
2. **Authentication & Multi-Tenant PostgreSQL (`Supabase Auth` + `Supabase PostgreSQL` + `RLS`):**
   - Email/password registration, login, password recovery, email callback, and optional onboarding (`/auth/*`)
   - Next.js 16 session & route guard in `src/proxy.ts` using `@supabase/ssr` (`getClaims()` / `getUser()`)
   - 11-table relational schema with Row Level Security (`supabase/migrations/202612120001_verdictiq_schema.sql`)
3. **Real LeetCode Problem & Profile Integration (`src/lib/leetcode/provider.ts`):**
   - Live public GraphQL queries for catalog search, random problem sampling, and public profile/recent accepted activity sync
   - Stores only permitted metadata and links to original LeetCode pages (never redistributes copyrighted full statements)
4. **Practice Tracking, Analytics, Mastery & Mistake Forensics (`/overview`, `/problems`, `/practice`, `/analytics`, `/mastery`, `/forensics`, `/profile`):**
   - Live elapsed practice timer, self-reported verdicts, deterministic + optional AI post-practice mistake forensics
   - Real-time synchronization via `@tanstack/react-query` + Supabase Realtime (`postgres_changes`)
   - Evidence-weighted Topic Mastery & Concept Prerequisite Graph (`src/lib/mastery/engine.ts`)

---

## Environment Variables (Zero-Cost Stack)

Copy `.env.example` to `.env.local` (never commit `.env*` secrets):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Required for Auth & DB | Supabase project URL (Free Tier) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Required for Auth & DB | Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (server-only) | Never prefix with `NEXT_PUBLIC_` |
| `GEMINI_API_KEY` | Optional | Google AI Studio free-tier API key (Deterministic mode works without it) |
| `GEMINI_MODEL` | Optional | Default: `gemini-3.8-flash` |
| `AUDIT_ACCESS_TOKEN` | Optional | Shared server token protecting public AI audit endpoint |

---

## Supabase Setup & Migration Instructions

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run the full migration file: `supabase/migrations/202612120001_verdictiq_schema.sql`.
3. In **Authentication -> Providers -> Email**, verify Email provider is enabled.
4. In **Authentication -> URL Configuration**:
   - Set **Site URL** to `http://localhost:3000` (or your Vercel URL).
   - Add Redirect URLs: `http://localhost:3000/auth/callback` and `https://<your-vercel-domain>/auth/callback`.
5. In **Project Settings -> API**, copy the Project URL and Publishable Key into `.env.local` (and Vercel Environment Variables).

---

## Local Verification Commands

```bash
npm install
npm run typecheck   # TypeScript strict checks (tsc --noEmit)
npm run lint        # ESLint
npm run test        # Vitest unit & integration test suite
npm run build       # Production Next.js build
```

---

## Deployment on Vercel Hobby

1. Push the repository to **GitHub Free**.
2. Import the repository in **Vercel Hobby**.
3. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEMINI_API_KEY`, and `GEMINI_MODEL` in Vercel Environment Variables.
4. Deploy and update Supabase Auth Redirect URLs with your production domain.
