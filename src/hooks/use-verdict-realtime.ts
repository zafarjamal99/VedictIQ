"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthenticatedDashboardSnapshot } from "@/lib/db/queries";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function useDashboardSnapshot(userId: string | null | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !userId) return;

    const channel = supabase
      .channel(`verdictiq-user-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "practice_sessions", filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", userId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "submissions", filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", userId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "audit_reports", filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", userId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "topic_mastery", filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", userId] }),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  return useQuery<AuthenticatedDashboardSnapshot>({
    queryKey: ["dashboard-snapshot", userId ?? "guest"],
    enabled: Boolean(userId),
    queryFn: async () => {
      const res = await fetch("/api/analytics/overview", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Failed to load live dashboard analytics.");
      }
      return res.json();
    },
  });
}
