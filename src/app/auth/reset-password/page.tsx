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

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowserClient();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!supabase) {
    return (
      <SupabaseSetupOrAuthCard configured={false} featureName="Password Reset" />
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      toast.success("Password updated.");
      router.push("/overview");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] flex flex-col">
      <header className="h-16 border-b border-[var(--border-subtle)] px-6 flex items-center">
        <Link href="/">
          <VerdictIQLogo size={24} showWordmark />
        </Link>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[400px] space-y-5"
        >
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Set a new password
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Choose a password with at least 8 characters.
            </p>
          </div>
          {errorMsg && (
            <div className="rounded-[6px] border border-[var(--semantic-critical)]/30 bg-[var(--semantic-critical-bg)] px-3.5 py-2.5 text-xs text-[var(--semantic-critical)]">
              {errorMsg}
            </div>
          )}
          <div>
            <FieldLabel htmlFor="new-pw" required>
              New password
            </FieldLabel>
            <TextInput
              id="new-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="confirm-pw" required>
              Confirm new password
            </FieldLabel>
            <TextInput
              id="confirm-pw"
              type="password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
            Update Password
          </Button>
        </form>
      </div>
    </div>
  );
}
