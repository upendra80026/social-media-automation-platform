"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  Clock,
  FileEdit,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Share2,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
  FlaskConical,
  ChevronRight
} from "lucide-react";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: string;
  timezone: string;
  businesses: Array<{
    id: string;
    name: string;
    industry: string;
  }>;
}

interface NotificationItem {
  id: string;
  action: string;
  createdAt: string;
  post?: { id: string; title: string; platform: string } | null;
}

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/generate", label: "AI Content Generator", icon: Sparkles },
      { href: "/editor", label: "Content Editor", icon: FileEdit },
      { href: "/approvals", label: "Approval Center", icon: CheckSquare }
    ]
  },
  {
    label: "Automation & Publishing",
    items: [
      { href: "/calendar", label: "Content Calendar", icon: CalendarDays },
      { href: "/scheduled", label: "Scheduled Posts", icon: Clock },
      { href: "/history", label: "Publishing History", icon: History },
      { href: "/failed-jobs", label: "Failed Jobs", icon: AlertTriangle }
    ]
  },
  {
    label: "Insights & Account",
    items: [
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/social-channels", label: "Social Channels", icon: Share2 },
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/profile", label: "Profile", icon: UserIcon }
    ]
  }
];

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadIndicators() {
      try {
        const [actRes, statsRes] = await Promise.all([
          fetch("/api/activity"),
          fetch("/api/analytics")
        ]);
        if (!active) return;
        if (actRes.ok) {
          const actData = await actRes.json();
          setNotifications((actData.logs || []).slice(0, 8));
        }
        if (statsRes.ok) {
          const statsData = await statsRes.json();
          setPendingCount(statsData.stats?.pendingApprovals ?? 0);
          setFailedCount(statsData.stats?.failedJobs ?? 0);
        }
      } catch {
        // Non-fatal topbar poll
      }
    }
    loadIndicators();
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Signed out safely");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out");
    }
  }

  const activeBusiness = user.businesses[0];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-card border-r">
      <div className="flex h-16 items-center gap-2.5 px-5 border-b">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold shadow-sm">
          SP
        </div>
        <div className="flex flex-col">
          <span className="font-semibold tracking-tight text-sm leading-none">SocialPilot AI</span>
          <span className="text-[11px] text-muted-foreground mt-1 truncate max-w-[155px]">
            {activeBusiness?.name || "Workspace"}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.href === "/approvals" && pendingCount > 0 && (
                    <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                      {pendingCount}
                    </Badge>
                  )}
                  {item.href === "/failed-jobs" && failedCount > 0 && (
                    <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                      {failedCount}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      <div className="border-t p-3">
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-2.5 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-1.5 font-semibold">
            <FlaskConical className="h-3.5 w-3.5 shrink-0" />
            Mock Publisher Mode
          </div>
          <p className="mt-1 text-[11px] opacity-90 leading-relaxed">
            Publishing runs via BullMQ & Mock Provider simulation unless Meta API tokens are configured.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-3 z-20"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </Button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-card/90 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {activeBusiness?.name || "SocialPilot AI"}
              </span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="capitalize">
                {pathname.replace("/", "").replace(/-/g, " ").split("/")[0] || "dashboard"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme Toggle */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Toggle color theme"
            >
              <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>

            {/* Notifications Dropdown */}
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {(pendingCount > 0 || failedCount > 0) && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />
                )}
              </Button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border bg-popover p-3 shadow-lg z-50">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <span className="text-sm font-semibold">Activity & Alerts</span>
                    <button
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setNotifOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2 max-h-72 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        No recent activity recorded yet.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <Link
                          key={item.id}
                          href={item.post ? `/editor/${item.post.id}` : "/history"}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg p-2 hover:bg-muted transition-colors"
                        >
                          <p className="text-xs font-medium text-foreground">
                            {item.action.replace(/_/g, " ")}
                          </p>
                          {item.post && (
                            <p className="text-[11px] text-muted-foreground truncate">
                              {item.post.title} ({item.post.platform})
                            </p>
                          )}
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {formatRelativeTime(item.createdAt)}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                className="gap-2 pl-2 pr-3"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary text-xs font-semibold">
                  {user.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden md:inline max-w-[120px] truncate">{user.name}</span>
              </Button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border bg-popover p-2 shadow-lg z-50">
                  <div className="px-2 py-1.5 border-b mb-1">
                    <p className="text-sm font-medium truncate">{user.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <UserIcon className="h-4 w-4" />
                    Profile
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <Settings className="h-4 w-4" />
                    Workspace Settings
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

