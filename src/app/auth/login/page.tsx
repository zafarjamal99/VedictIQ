"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import { Button } from "@/components/ui/button";
import { FieldLabel, TextInput } from "@/components/ui/input-primitives";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { toast } from "sonner";

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirectTo") || "/overview";
  const supabase = createSupabaseBrowserClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!supabase) {
    return (
      <div className="min-h-screen bg-[var(--bg-main)] flex flex-col">
        <header className="h-16 border-b border-[var(--border-subtle)] px-6 flex items-center justify-between">
          <Link href="/">
            <VerdictIQLogo size={22} showWordmark />
          </Link>
          <Link href="/workspace">
            <Button variant="ghost" size="sm">
              Problem Auditor
            </Button>
          </Link>
        </header>
        <SupabaseSetupOrAuthCard configured={false} featureName="User Accounts" />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      toast.success("Signed in.");
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] flex flex-col">
      <header className="h-16 border-b border-[var(--border-subtle)] px-6 flex items-center justify-between">
        <Link href="/">
          <VerdictIQLogo size={22} showWordmark />
        </Link>
        <Link href="/workspace">
          <Button variant="ghost" size="sm">
            Problem Auditor
          </Button>
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px] space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Welcome back
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Sign in to continue to your workspace and analytics.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-[6px] border border-[rgba(220,38,38,0.3)] bg-[rgba(220,38,38,0.06)] px-3.5 py-2.5 text-xs text-[var(--semantic-critical)]"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="login-email" required>
                Email
              </FieldLabel>
              <TextInput
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@organization.org"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-xs font-medium text-[var(--text-primary)]"
                >
                  Password <span className="text-[var(--semantic-critical)]">*</span>
                </label>
                <Link
                  href="/auth/forgot-password"
                  className="text-xs text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                >
                  Forgot password?
                </Link>
              </div>
              <TextInput
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
              Sign in
            </Button>
          </form>

          <div className="border-t border-[var(--border-subtle)] pt-5 text-xs text-[var(--text-secondary)]">
            Don&apos;t have an account?{" "}
            <Link
              href="/auth/register"
              className="font-medium text-[var(--text-primary)] underline underline-offset-4"
            >
              Create account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-main)]" />}>
      <LoginInner />
    </Suspense>
  );
}
