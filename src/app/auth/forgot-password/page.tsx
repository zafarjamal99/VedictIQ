"use client";

import React, { useState } from "react";
import Link from "next/link";
import { SupabaseSetupOrAuthCard } from "@/components/shared/supabase-setup-card";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import { Button } from "@/components/ui/button";
import { FieldLabel, TextInput } from "@/components/ui/input-primitives";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const supabase = createSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!supabase) {
    return (
      <SupabaseSetupOrAuthCard configured={false} featureName="Password Recovery" />
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const origin = window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] flex flex-col">
      <header className="h-16 border-b border-[var(--border-subtle)] px-6 flex items-center justify-between">
        <Link href="/">
          <VerdictIQLogo size={24} showWordmark />
        </Link>
        <Link href="/auth/login">
          <Button variant="ghost" size="sm">
            Back to Sign in
          </Button>
        </Link>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px] space-y-6">
          {sent ? (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Check your inbox
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                If an account exists for {email}, follow the reset link in your inbox.
              </p>
              <Link href="/auth/login" className="block">
                <Button variant="primary" size="lg" className="w-full">
                  Return to Sign in
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  Reset password
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  Enter your registered email address to receive a recovery link.
                </p>
              </div>
              {errorMsg && (
                <div className="rounded-[6px] border border-[var(--semantic-critical)]/30 bg-[var(--semantic-critical-bg)] px-3.5 py-2.5 text-xs text-[var(--semantic-critical)]">
                  {errorMsg}
                </div>
              )}
              <div>
                <FieldLabel htmlFor="forgot-email" required>
                  Email address
                </FieldLabel>
                <TextInput
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
                Send Reset Link
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
