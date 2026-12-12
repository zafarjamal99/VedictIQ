"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import { Button } from "@/components/ui/button";
import { FieldLabel, TextInput } from "@/components/ui/input-primitives";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowserClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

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
        <SupabaseSetupOrAuthCard configured={false} featureName="User Registration" />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Password and confirmation do not match.");
      return;
    }

    setLoading(true);
    try {
      const origin = window.location.origin;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${origin}/auth/callback?next=/auth/onboarding`,
        },
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      if (data.session) {
        toast.success("Account created.");
        router.push("/auth/onboarding");
        router.refresh();
      } else {
        setVerificationSent(true);
      }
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
        <Link href="/auth/login">
          <Button variant="ghost" size="sm">
            Log in
          </Button>
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px] space-y-6">
          {verificationSent ? (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
                Verify your email
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                We sent a verification link to <span className="font-mono text-[var(--text-primary)]">{email}</span>. Open it to activate your account.
              </p>
              <Link href="/auth/login">
                <Button variant="primary" size="lg" className="w-full">
                  Return to Log in
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                  Create your account
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  Save audits, track practice sessions, and measure topic mastery.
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
                  <FieldLabel htmlFor="reg-name" required>
                    Full name
                  </FieldLabel>
                  <TextInput
                    id="reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="reg-email" required>
                    Email
                  </FieldLabel>
                  <TextInput
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@university.edu"
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="reg-password" required hint="Min 8 characters">
                    Password
                  </FieldLabel>
                  <TextInput
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="reg-confirm" required>
                    Confirm password
                  </FieldLabel>
                  <TextInput
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>

                <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
                  Create account
                </Button>
              </form>

              <div className="border-t border-[var(--border-subtle)] pt-5 text-xs text-[var(--text-secondary)]">
                Already have an account?{" "}
                <Link
                  href="/auth/login"
                  className="font-medium text-[var(--text-primary)] underline underline-offset-4"
                >
                  Log in
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
