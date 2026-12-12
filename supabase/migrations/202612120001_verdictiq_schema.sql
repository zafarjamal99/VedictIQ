-- VerdictIQ PostgreSQL Schema & Row Level Security Migration
-- Target: Supabase Free Tier (PostgreSQL 15+)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  leetcode_username TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'cpp',
  experience_level TEXT NOT NULL DEFAULT 'intermediate',
  target_difficulty TEXT NOT NULL DEFAULT 'medium',
  learning_goals TEXT[] NOT NULL DEFAULT '{}',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Problems (public permitted metadata cache — no copyrighted full statements stored)
CREATE TABLE IF NOT EXISTS public.problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'leetcode',
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  topic_tags TEXT[] NOT NULL DEFAULT '{}',
  acceptance_rate NUMERIC(5,2),
  external_url TEXT NOT NULL,
  is_premium BOOLEAN NOT NULL DEFAULT FALSE,
  permitted_content TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_problems_source_external_id UNIQUE (source, external_id),
  CONSTRAINT uq_problems_source_slug UNIQUE (source, slug)
);

CREATE INDEX IF NOT EXISTS idx_problems_difficulty ON public.problems(difficulty);
CREATE INDEX IF NOT EXISTS idx_problems_topic_tags ON public.problems USING GIN(topic_tags);

-- 3. Practice Sessions
CREATE TABLE IF NOT EXISTS public.practice_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  problem_id UUID NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  active_duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (active_duration_seconds >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'abandoned')),
  language TEXT NOT NULL DEFAULT 'cpp',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_practice_sessions_user_id ON public.practice_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_practice_sessions_problem_id ON public.practice_sessions(problem_id);

-- 4. Submissions
CREATE TABLE IF NOT EXISTS public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  problem_id UUID NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  practice_session_id UUID REFERENCES public.practice_sessions(id) ON DELETE SET NULL,
  external_submission_id TEXT,
  verdict TEXT NOT NULL CHECK (verdict IN (
    'Accepted',
    'Wrong Answer',
    'Time Limit Exceeded',
    'Memory Limit Exceeded',
    'Runtime Error',
    'Compilation Error',
    'Not completed'
  )),
  verdict_source TEXT NOT NULL DEFAULT 'self_reported' CHECK (verdict_source IN ('self_reported', 'leetcode_public_import')),
  execution_time_ms INTEGER,
  memory_usage_kb INTEGER,
  source_code TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data_source TEXT NOT NULL DEFAULT 'verdictiq_practice',
  verification_status TEXT NOT NULL DEFAULT 'SELF_REPORTED' CHECK (verification_status IN ('SELF_REPORTED', 'EXTERNAL_PUBLIC_ACCEPTED', 'UNVERIFIED'))
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_id ON public.submissions(user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_problem_id ON public.submissions(problem_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_submissions_external_id
  ON public.submissions(user_id, external_submission_id)
  WHERE external_submission_id IS NOT NULL;

-- 5. Audit Reports
CREATE TABLE IF NOT EXISTS public.audit_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  problem_id UUID REFERENCES public.problems(id) ON DELETE SET NULL,
  problem_title TEXT NOT NULL,
  authorized_problem_input JSONB NOT NULL,
  audit_mode TEXT NOT NULL CHECK (audit_mode IN ('full', 'quick')),
  overall_score INTEGER,
  difficulty_estimate JSONB NOT NULL,
  assessment_coverage INTEGER NOT NULL,
  publication_readiness TEXT NOT NULL,
  structured_report JSONB NOT NULL,
  model_identifier TEXT,
  rubric_version TEXT NOT NULL DEFAULT 'v1.0.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_reports_user_id ON public.audit_reports(user_id, created_at DESC);

-- 6. Audit Findings
CREATE TABLE IF NOT EXISTS public.audit_findings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_report_id UUID NOT NULL REFERENCES public.audit_reports(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  title TEXT NOT NULL,
  evidence TEXT NOT NULL,
  explanation TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  detection_source TEXT NOT NULL CHECK (detection_source IN ('rule', 'ai', 'hybrid')),
  verification_status TEXT NOT NULL,
  confidence TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_findings_report_id ON public.audit_findings(audit_report_id);

-- 7. Topic Mastery
CREATE TABLE IF NOT EXISTS public.topic_mastery (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  attempted_count INTEGER NOT NULL DEFAULT 0,
  solved_count INTEGER NOT NULL DEFAULT 0,
  mastery_score NUMERIC(5,2),
  confidence TEXT NOT NULL DEFAULT 'insufficient_data' CHECK (confidence IN ('insufficient_data', 'low', 'medium', 'high')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_topic_mastery_user_topic UNIQUE (user_id, topic)
);

CREATE INDEX IF NOT EXISTS idx_topic_mastery_user_id ON public.topic_mastery(user_id);

-- 8. Mistake Records
CREATE TABLE IF NOT EXISTS public.mistake_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_id UUID REFERENCES public.submissions(id) ON DELETE CASCADE,
  mistake_category TEXT NOT NULL,
  supporting_evidence TEXT NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  analysis_source TEXT NOT NULL CHECK (analysis_source IN ('deterministic', 'ai', 'hybrid')),
  explanation TEXT NOT NULL DEFAULT '',
  suggested_improvement TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mistake_records_user_id ON public.mistake_records(user_id, created_at DESC);

-- 9. Recommendations
CREATE TABLE IF NOT EXISTS public.recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  problem_id UUID REFERENCES public.problems(id) ON DELETE CASCADE,
  recommendation_type TEXT NOT NULL CHECK (recommendation_type IN ('weakness_remediation', 'prerequisite_gap', 'difficulty_progression', 'onboarding')),
  reason TEXT NOT NULL,
  supporting_evidence TEXT NOT NULL DEFAULT '',
  expected_objective TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recommendations_user_id ON public.recommendations(user_id, created_at DESC);

-- 10. Sync Logs
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'leetcode',
  status TEXT NOT NULL CHECK (status IN ('ok', 'partial', 'error')),
  imported_record_count INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_user_id ON public.sync_logs(user_id, synced_at DESC);

-- 11. User Activity
CREATE TABLE IF NOT EXISTS public.user_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL,
  related_entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_user_id ON public.user_activity(user_id, created_at DESC);

-- Trigger: auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_problems_updated_at ON public.problems;
CREATE TRIGGER trg_problems_updated_at
  BEFORE UPDATE ON public.problems
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Trigger: auto-create profile on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Controlled catalog upsert RPC (prevents arbitrary user UPDATE/DELETE on shared problems)
CREATE OR REPLACE FUNCTION public.upsert_catalog_problems(p_rows JSONB)
RETURNS SETOF public.problems AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to cache problem metadata';
  END IF;

  RETURN QUERY
  INSERT INTO public.problems (
    external_id,
    source,
    title,
    slug,
    difficulty,
    topic_tags,
    acceptance_rate,
    external_url,
    is_premium,
    permitted_content,
    fetched_at
  )
  SELECT
    r.external_id,
    COALESCE(r.source, 'leetcode'),
    r.title,
    r.slug,
    r.difficulty,
    COALESCE(r.topic_tags, '{}'),
    r.acceptance_rate,
    r.external_url,
    COALESCE(r.is_premium, FALSE),
    NULL, -- Never persist restricted copyrighted problem bodies
    NOW()
  FROM jsonb_to_recordset(p_rows) AS r(
    external_id TEXT,
    source TEXT,
    title TEXT,
    slug TEXT,
    difficulty TEXT,
    topic_tags TEXT[],
    acceptance_rate NUMERIC(5,2),
    external_url TEXT,
    is_premium BOOLEAN
  )
  ON CONFLICT (source, slug) DO UPDATE SET
    title = EXCLUDED.title,
    difficulty = EXCLUDED.difficulty,
    topic_tags = EXCLUDED.topic_tags,
    acceptance_rate = EXCLUDED.acceptance_rate,
    external_url = EXCLUDED.external_url,
    is_premium = EXCLUDED.is_premium,
    fetched_at = NOW(),
    updated_at = NOW()
  RETURNING *;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================================
-- ROW LEVEL SECURITY (Strict Multi-Tenant Isolation)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mistake_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE USING (auth.uid() = id);

-- Problems policies (read-only for authenticated users; writes go through SECURITY DEFINER RPC)
CREATE POLICY "problems_select_authenticated" ON public.problems
  FOR SELECT TO authenticated USING (TRUE);

-- Practice sessions policies
CREATE POLICY "practice_sessions_own_all" ON public.practice_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Submissions policies
CREATE POLICY "submissions_own_all" ON public.submissions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Audit reports policies
CREATE POLICY "audit_reports_own_all" ON public.audit_reports
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Audit findings policies (scoped via parent audit_report ownership)
CREATE POLICY "audit_findings_select_own" ON public.audit_findings
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.audit_reports ar
      WHERE ar.id = audit_report_id AND ar.user_id = auth.uid()
    )
  );
CREATE POLICY "audit_findings_insert_own" ON public.audit_findings
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.audit_reports ar
      WHERE ar.id = audit_report_id AND ar.user_id = auth.uid()
    )
  );
CREATE POLICY "audit_findings_delete_own" ON public.audit_findings
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.audit_reports ar
      WHERE ar.id = audit_report_id AND ar.user_id = auth.uid()
    )
  );

-- Topic mastery policies
CREATE POLICY "topic_mastery_own_all" ON public.topic_mastery
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Mistake records policies
CREATE POLICY "mistake_records_own_all" ON public.mistake_records
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Recommendations policies
CREATE POLICY "recommendations_own_all" ON public.recommendations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Sync logs policies
CREATE POLICY "sync_logs_select_own" ON public.sync_logs
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "sync_logs_insert_own" ON public.sync_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- User activity policies
CREATE POLICY "user_activity_select_own" ON public.user_activity
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "user_activity_insert_own" ON public.user_activity
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Enable Realtime on user-facing live tables
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.practice_sessions,
  public.submissions,
  public.audit_reports,
  public.topic_mastery,
  public.recommendations,
  public.user_activity;
