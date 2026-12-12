"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Compass,
  FileCode2,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Microscope,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Sun,
  Timer,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/components/layout/theme-provider";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FieldLabel, TextInput } from "@/components/ui/input-primitives";
import {
  getSessionAccessToken,
  loadPreferences,
  savePreferences,
  setSessionAccessToken,
} from "@/lib/storage";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export interface HealthInfo {
  status: string;
  capabilities: {
    deterministicEngine: boolean;
    aiConfigured: boolean;
    configuredModel: string | null;
    requiresAccessToken: boolean;
    supabaseConfigured?: boolean;
  };
}

let cachedHealthPromise: Promise<HealthInfo | null> | null = null;
export function fetchHealthOnce(): Promise<HealthInfo | null> {
  if (!cachedHealthPromise) {
    cachedHealthPromise = fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<HealthInfo>) : null))
      .catch(() => null);
  }
  return cachedHealthPromise;
}

const shellListeners = new Set<() => void>();
function subscribeShellStore(cb: () => void) {
  shellListeners.add(cb);
  return () => {
    shellListeners.delete(cb);
  };
}
function notifyShellStore() {
  shellListeners.forEach((cb) => cb());
}

export function AppShell({
  children,
  pageTitle,
  breadcrumbContext,
  headerActions,
  health,
}: {
  children: React.ReactNode;
  pageTitle: string;
  breadcrumbContext?: string;
  headerActions?: React.ReactNode;
  health?: HealthInfo | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { theme, toggleTheme } = useTheme();
  const collapsed = useSyncExternalStore(
    subscribeShellStore,
    () => loadPreferences().sidebarCollapsed,
    () => false,
  );
  const hasToken = useSyncExternalStore(
    subscribeShellStore,
    () => Boolean(getSessionAccessToken()),
    () => false,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedHealth, setFetchedHealth] = useState<HealthInfo | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const localHealth = health ?? fetchedHealth;

  useEffect(() => {
    if (health) return;
    let cancelled = false;
    fetchHealthOnce().then((data) => {
      if (!cancelled && data) setFetchedHealth(data);
    });
    return () => {
      cancelled = true;
    };
  }, [health]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      if (!session?.user) {
        queryClient.clear();
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [queryClient]);

  const toggleCollapse = () => {
    const prefs = loadPreferences();
    savePreferences({ ...prefs, sidebarCollapsed: !collapsed });
    notifyShellStore();
  };

  const handleOpenSettings = () => {
    setTokenInput(getSessionAccessToken());
    setSettingsOpen(true);
  };

  const handleSaveToken = (e: React.FormEvent) => {
    e.preventDefault();
    setSessionAccessToken(tokenInput);
    notifyShellStore();
    setSettingsOpen(false);
    toast.success(
      tokenInput.trim()
        ? "Workspace access token saved for this browser session."
        : "Workspace access token cleared.",
    );
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    queryClient.clear();
    toast.success("Signed out.");
    router.push("/auth/login");
    router.refresh();
  };

  const navItems = [
    { href: "/overview", label: "Overview", icon: LayoutDashboard },
    { href: "/problems", label: "Problem Explorer", icon: Compass },
    { href: "/practice", label: "Practice", icon: Timer },
    { href: "/analytics", label: "Performance", icon: BarChart3 },
    { href: "/mastery", label: "Topic Mastery", icon: GitBranch },
    { href: "/forensics", label: "Mistake Forensics", icon: Microscope },
    { href: "/workspace", label: "Problem Auditor", icon: FileCode2 },
    { href: "/reports", label: "Audit History", icon: History },
    { href: "/methodology", label: "Methodology", icon: BookOpen },
  ];

  const renderNavLinks = (isMobile = false) => (
    <nav aria-label="Primary Navigation" className="flex flex-col gap-0.5 px-2.5 py-3">
      {navItems.map((item, idx) => {
        const Icon = item.icon;
        const active = pathname.startsWith(item.href);
        return (
          <React.Fragment key={item.href}>
            {idx === 6 && (
              <div className="my-2 border-t border-[var(--border-subtle)]" />
            )}
            <Link
              href={item.href}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]",
                active
                  ? "bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium"
                  : "text-[var(--text-secondary)] font-normal hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)]",
                collapsed && !isMobile && "justify-center px-2",
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-full bg-[var(--text-primary)]"
                />
              )}
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 stroke-[1.6]",
                  active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
                )}
                aria-hidden="true"
              />
              {(!collapsed || isMobile) && <span>{item.label}</span>}
            </Link>
          </React.Fragment>
        );
      })}

      <button
        type="button"
        onClick={() => {
          if (isMobile) setMobileOpen(false);
          handleOpenSettings();
        }}
        title={collapsed && !isMobile ? "Settings" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-[6px] px-3 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] cursor-pointer",
          collapsed && !isMobile && "justify-center px-2",
        )}
      >
        <Settings
          className="h-4 w-4 shrink-0 stroke-[1.6] text-[var(--text-muted)]"
          aria-hidden="true"
        />
        {(!collapsed || isMobile) && <span>Settings</span>}
      </button>
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-main)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden md:flex sticky top-0 h-screen flex-col shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-[width] duration-200",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div
          className={cn(
            "h-16 shrink-0 flex items-center border-b border-[var(--border-subtle)] px-3.5",
            collapsed ? "justify-center" : "justify-between",
          )}
        >
          <Link
            href="/"
            aria-label="VerdictIQ Home"
            className="rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
          >
            <VerdictIQLogo size={22} showWordmark={!collapsed} />
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapse}
              className="rounded-[6px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] cursor-pointer"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4 stroke-[1.6]" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-2.5">
            <button
              type="button"
              onClick={toggleCollapse}
              className="rounded-[6px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] cursor-pointer"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto">{renderNavLinks(false)}</div>

        <div className="shrink-0 border-t border-[var(--border-subtle)] px-3 py-3 space-y-2">
          {!collapsed ? (
            <>
              {userEmail ? (
                <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-2">
                  <Link
                    href="/profile"
                    className="flex items-center gap-2 min-w-0 text-xs text-[var(--text-primary)] hover:underline"
                  >
                    <User className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{userEmail}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="Log out"
                    aria-label="Log out"
                    className="text-[var(--text-muted)] hover:text-[var(--semantic-critical)] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <Link
                  href="/auth/login"
                  className="flex items-center justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span>Log in</span>
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                </Link>
              )}

              <div className="flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
                <span>Theme</span>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-standard)] bg-[var(--bg-main)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-3 w-3" aria-hidden="true" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3 w-3" aria-hidden="true" />
                      <span>Dark</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
                className="rounded-[6px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden no-print">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[var(--border-standard)] bg-[var(--bg-sidebar)]">
            <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
              <Link href="/" onClick={() => setMobileOpen(false)}>
                <VerdictIQLogo size={22} showWordmark />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-[6px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNavLinks(true)}</div>
            <div className="border-t border-[var(--border-subtle)] px-4 py-3 flex items-center justify-between text-xs">
              <Link
                href={userEmail ? "/profile" : "/auth/login"}
                onClick={() => setMobileOpen(false)}
                className="font-medium text-[var(--text-primary)]"
              >
                {userEmail ? "Profile" : "Log in"}
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-standard)] bg-[var(--bg-main)] px-2.5 py-1 text-[var(--text-primary)]"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span>{theme === "dark" ? "Light" : "Dark"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/95 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden rounded-[6px] border border-[var(--border-standard)] p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-sidebar)]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-xs">
              <Link
                href="/"
                className="hidden lg:inline text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                VerdictIQ
              </Link>
              <ChevronRight
                className="hidden lg:inline h-3.5 w-3.5 text-[var(--text-disabled)] shrink-0"
                aria-hidden="true"
              />
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                {pageTitle}
              </h1>
              {breadcrumbContext && (
                <>
                  <ChevronRight
                    className="hidden xl:inline h-3.5 w-3.5 text-[var(--text-disabled)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="hidden xl:inline truncate text-[var(--text-muted)]">
                    {breadcrumbContext}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {headerActions && (
              <div className="hidden sm:flex items-center">{headerActions}</div>
            )}
            <Link href={userEmail ? "/profile" : "/auth/login"}>
              <Button variant="ghost" size="sm">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {userEmail ? "Profile" : "Log in"}
                </span>
              </Button>
            </Link>
          </div>
        </header>

        {headerActions && (
          <div className="no-print sm:hidden border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-4 py-2 flex items-center justify-end">
            {headerActions}
          </div>
        )}

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Settings Dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent
          title="Settings"
          description="Appearance, session AI access token, and local storage preferences."
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-3">
              <div>
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  Color Theme
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Light monochrome is primary; dark theme is optional.
                </div>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={toggleTheme}>
                {theme === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Switch to Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Switch to Dark</span>
                  </>
                )}
              </Button>
            </div>

            <form onSubmit={handleSaveToken} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <div>
                <FieldLabel
                  htmlFor="settings-access-token"
                  hint={
                    localHealth?.capabilities.requiresAccessToken
                      ? hasToken
                        ? "Token configured"
                        : "Required for full AI audit"
                      : "Optional on this host"
                  }
                >
                  Server AI Access Token (AUDIT_ACCESS_TOKEN)
                </FieldLabel>
                <TextInput
                  id="settings-access-token"
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Enter access token if configured..."
                />
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Stored in browser sessionStorage only for this tab session.</span>
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSettingsOpen(false)}
                >
                  Close
                </Button>
                <Button type="submit" variant="primary">
                  Save Settings
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
