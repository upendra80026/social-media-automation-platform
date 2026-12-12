"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  RefreshCw,
  Send,
  Sparkles
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { PlatformBadge, PostStatusBadge, PublishStatusBadge } from "@/components/posts/status-badges";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";

interface DashboardAnalytics {
  stats: {
    totalPosts: number;
    draftPosts: number;
    pendingApprovals: number;
    approvedPosts: number;
    rejectedPosts: number;
    editedPosts: number;
    scheduledPosts: number;
    publishedPosts: number;
    failedJobs: number;
    totalJobs: number;
    publishSuccessRate: number;
  };
  platformDistribution: Array<{ platform: string; count: number }>;
  timeline: Array<{ date: string; created: number; published: number }>;
  upcomingScheduled: Array<{
    id: string;
    title: string;
    platform: string;
    status: string;
    publishStatus: string;
    scheduledFor: string;
    socialAccount?: { accountName: string; accountHandle: string } | null;
  }>;
  recentFailedJobs: Array<{
    id: string;
    platform: string;
    lastError: string | null;
    attemptsMade: number;
    maxAttempts: number;
    updatedAt: string;
    post: { id: string; title: string; platform: string; status: string };
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    createdAt: string;
    post?: { id: string; title: string; platform: string } | null;
  }>;
  queueHealth: {
    connected: boolean;
    error?: string;
    counts: Record<string, number>;
  };
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analytics", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error?.message || "Failed to load dashboard metrics");
      }
      const json = (await res.json()) as DashboardAnalytics;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleRetryJob(jobId: string) {
    setRetryingJobId(jobId);
    try {
      const res = await fetch(`/api/jobs/${jobId}/retry`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error?.message || "Could not retry publishing job");
        return;
      }
      toast.success("Job re-queued for background publishing");
      await loadDashboard();
    } catch {
      toast.error("Network error while retrying job");
    } finally {
      setRetryingJobId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-9 w-36" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-3">
          <AlertTriangle className="h-10 w-10 text-destructive" />
          <h2 className="text-lg font-semibold">Unable to load dashboard</h2>
          <p className="text-sm text-muted-foreground max-w-md">{error}</p>
          <Button onClick={loadDashboard} variant="outline">
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statCards = [
    {
      label: "Total Posts",
      value: data.stats.totalPosts,
      icon: Layers,
      accent: "text-primary",
      href: "/editor"
    },
    {
      label: "Draft Posts",
      value: data.stats.draftPosts,
      icon: FileText,
      accent: "text-slate-500",
      href: "/editor?status=DRAFT"
    },
    {
      label: "Pending Approvals",
      value: data.stats.pendingApprovals,
      icon: Clock,
      accent: "text-amber-500",
      href: "/approvals"
    },
    {
      label: "Scheduled Posts",
      value: data.stats.scheduledPosts,
      icon: Clock,
      accent: "text-blue-500",
      href: "/scheduled"
    },
    {
      label: "Published Posts",
      value: data.stats.publishedPosts,
      icon: Send,
      accent: "text-emerald-500",
      href: "/history"
    },
    {
      label: "Failed Jobs",
      value: data.stats.failedJobs,
      icon: AlertTriangle,
      accent: "text-red-500",
      href: "/failed-jobs"
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Command Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Live database metrics, editorial approval pipeline, and BullMQ publishing status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={data.queueHealth.connected ? "success" : "destructive"}>
            {data.queueHealth.connected ? "Redis Queue Connected" : "Redis Queue Offline"}
          </Badge>
          <Button variant="outline" size="sm" onClick={loadDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/generate">
              <Sparkles className="h-3.5 w-3.5" />
              Generate AI Post
            </Link>
          </Button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group">
              <Card className="transition-all hover:border-primary/40 hover:shadow-md h-full">
                <CardContent className="p-4 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">{card.label}</span>
                    <Icon className={`h-4 w-4 ${card.accent}`} />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="text-2xl font-bold">{card.value}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Content & Publishing Velocity (14 Days)</CardTitle>
            <CardDescription>Daily posts created vs. posts published via background workers</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.timeline}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="published"
                    name="Published"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Platform Distribution</CardTitle>
            <CardDescription>Total posts split across Facebook and Instagram</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.platformDistribution}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="platform" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Posts" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming Scheduled */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Upcoming Scheduled</CardTitle>
              <CardDescription>Approved posts queued in Redis</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/scheduled">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.upcomingScheduled.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No upcoming scheduled posts.
              </div>
            ) : (
              <div className="space-y-3">
                {data.upcomingScheduled.map((post) => (
                  <Link
                    key={post.id}
                    href={`/editor/${post.id}`}
                    className="block rounded-lg border p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{post.title}</span>
                      <PlatformBadge platform={post.platform} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{formatDateTime(post.scheduledFor)}</span>
                      <PublishStatusBadge status={post.publishStatus} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Failed Jobs */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Failed Jobs</CardTitle>
              <CardDescription>Retryable background publishing failures</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/failed-jobs">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentFailedJobs.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                Zero failed publishing jobs.
              </div>
            ) : (
              <div className="space-y-3">
                {data.recentFailedJobs.map((job) => (
                  <div key={job.id} className="rounded-lg border border-destructive/20 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/editor/${job.post.id}`}
                        className="font-medium text-sm truncate hover:underline"
                      >
                        {job.post.title}
                      </Link>
                      <PlatformBadge platform={job.platform} />
                    </div>
                    <p className="text-xs text-destructive line-clamp-2">
                      {job.lastError || "Publishing failed after retries."}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-muted-foreground">
                        Attempts: {job.attemptsMade}/{job.maxAttempts}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={retryingJobId === job.id}
                        onClick={() => handleRetryJob(job.id)}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${retryingJobId === job.id ? "animate-spin" : ""}`}
                        />
                        Retry Job
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Audit log of actions & approvals</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/history">History</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">No activity yet.</div>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {data.recentActivity.map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-2 border-b pb-2.5 last:border-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold tracking-tight">
                        {act.action.replace(/_/g, " ")}
                      </p>
                      {act.post && (
                        <Link
                          href={`/editor/${act.post.id}`}
                          className="text-xs text-primary hover:underline truncate block"
                        >
                          {act.post.title}
                        </Link>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Approval Quick Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Editorial Pipeline Breakdown</CardTitle>
          <CardDescription>
            Critical Rule: Posts must reach Approved status before scheduling or publishing.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <PostStatusBadge status="DRAFT" />
            <span className="font-semibold text-sm">{data.stats.draftPosts}</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <PostStatusBadge status="PENDING_APPROVAL" />
            <span className="font-semibold text-sm">{data.stats.pendingApprovals}</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <PostStatusBadge status="APPROVED" />
            <span className="font-semibold text-sm">{data.stats.approvedPosts}</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <PostStatusBadge status="EDITED" />
            <span className="font-semibold text-sm">{data.stats.editedPosts}</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <PostStatusBadge status="REJECTED" />
            <span className="font-semibold text-sm">{data.stats.rejectedPosts}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
