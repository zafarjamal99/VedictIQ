"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import { Button } from "@/components/ui/button";
import {
  FieldLabel,
  SelectInput,
  TextInput,
} from "@/components/ui/input-primitives";
import { cn } from "@/lib/utils";

const TOPIC_OPTIONS = [
  "Array",
  "Two Pointers",
  "Sliding Window",
  "Binary Search",
  "Dynamic Programming",
  "Graph",
  "Tree",
  "Greedy",
  "Backtracking",
  "Prefix Sum",
];

export default function OnboardingPage() {
  const router = useRouter();
  const [leetcodeUsername, setLeetcodeUsername] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("cpp");
  const [experienceLevel, setExperienceLevel] = useState("intermediate");
  const [targetDifficulty, setTargetDifficulty] = useState("medium");
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleGoal = (topic: string) => {
    setSelectedGoals((prev) =>
      prev.includes(topic)
        ? prev.filter((t) => t !== topic)
        : prev.length < 6
          ? [...prev, topic]
          : prev,
    );
  };

  const handleComplete = async (skip = false) => {
    setSaving(true);
    try {
      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferred_language: preferredLanguage,
          experience_level: experienceLevel,
          target_difficulty: targetDifficulty,
          learning_goals: skip ? [] : selectedGoals,
          onboarding_completed: true,
        }),
      });

      if (!skip && leetcodeUsername.trim()) {
        const res = await fetch("/api/profile/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: leetcodeUsername.trim() }),
        });
        if (!res.ok) {
          toast.warning("Saved preferences, but could not verify that LeetCode username.");
        }
      }

      toast.success("Setup complete.");
      router.push("/overview");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] flex flex-col">
      <header className="h-16 border-b border-[var(--border-subtle)] px-6 flex items-center justify-between">
        <Link href="/">
          <VerdictIQLogo size={22} showWordmark />
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => handleComplete(true)}
          disabled={saving}
        >
          Skip for now
        </Button>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Set up your workspace
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Optional preferences for starter recommendations. We never ask for LeetCode passwords or cookies.
            </p>
          </div>

          <div className="space-y-5 border-t border-[var(--border-subtle)] pt-6">
            <div>
              <FieldLabel htmlFor="onboard-lc" hint="Public username only">
                LeetCode username
              </FieldLabel>
              <TextInput
                id="onboard-lc"
                value={leetcodeUsername}
                onChange={(e) => setLeetcodeUsername(e.target.value)}
                placeholder="Optional public handle"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="onboard-lang">Language</FieldLabel>
                <SelectInput
                  id="onboard-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                >
                  <option value="cpp">C++</option>
                  <option value="python">Python</option>
                  <option value="java">Java</option>
                  <option value="javascript">JavaScript</option>
                  <option value="rust">Rust</option>
                </SelectInput>
              </div>

              <div>
                <FieldLabel htmlFor="onboard-exp">Experience</FieldLabel>
                <SelectInput
                  id="onboard-exp"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </SelectInput>
              </div>

              <div>
                <FieldLabel htmlFor="onboard-target">Target difficulty</FieldLabel>
                <SelectInput
                  id="onboard-target"
                  value={targetDifficulty}
                  onChange={(e) => setTargetDifficulty(e.target.value)}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </SelectInput>
              </div>
            </div>

            <div>
              <FieldLabel hint="Select up to 6">Focus topics</FieldLabel>
              <div className="flex flex-wrap gap-2 pt-1">
                {TOPIC_OPTIONS.map((topic) => {
                  const selected = selectedGoals.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleGoal(topic)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        selected
                          ? "border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                          : "border-[var(--border-standard)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-sidebar)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                      <span>{topic}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-5">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleComplete(true)}
              disabled={saving}
            >
              Skip
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              loading={saving}
              onClick={() => handleComplete(false)}
            >
              Continue
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
