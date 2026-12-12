"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { History, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformBadge, ProviderBadge, PublishStatusBadge } from "@/components/posts/status-badges";
import { formatDateTime } from "@/lib/utils";

interface JobRow {
  id: string;
  idempotencyKey: string;
  platform: string;
  provider: string;
  status: string;
  attemptsMade: number;
  maxAttempts: number;
  externalPostId: string | null;
  lastError: string | null;
  completedAt: string | null;
  createdAt: string;
  post: {
    id: string;
    title: string;
    platform: string;
  };
  socialAccount?: {
    accountName: string;
    accountHandle: string;
  } | null;
  attempts: Array<{
    id: string;
    attemptNumber: number;
    status: string;
    durationMs: number | null;
    errorMessage: string | null;
    startedAt: string;
  }>;
}

export default function PublishingHistoryPage() {
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/jobs${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setJobs(data.jobs || []);
    } catch {
      toast.error("Could not load publishing history");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Publishing History</h1>
          <p className="text-sm text-muted-foreground">
            Complete audit log of every publishing job, idempotency key, simulation flag, and attempt trace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            aria-label="Filter jobs by status"
          >
            <option value="ALL">All Job Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="QUEUED">Queued</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="PROCESSING">Processing</option>
            <option value="FAILED">Failed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <Button variant="outline" size="sm" onClick={loadJobs}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <History className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="font-medium">No publishing jobs found</p>
            <p className="text-sm text-muted-foreground">
              Approve a post and publish or schedule it to create background jobs.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Job Execution Ledger ({jobs.length})</CardTitle>
            <CardDescription>
              Mock Provider jobs are explicitly tagged as simulated and never claim real social posting.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Post</th>
                  <th className="pb-3 pr-4 font-medium">Channel & Provider</th>
                  <th className="pb-3 pr-4 font-medium">Status</th>
                  <th className="pb-3 pr-4 font-medium">Attempts</th>
                  <th className="pb-3 pr-4 font-medium">External / Sim ID</th>
                  <th className="pb-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {jobs.map((job) => (
                  <tr key={job.id} className="align-top">
                    <td className="py-3.5 pr-4">
                      <Link href={`/editor/${job.post.id}`} className="font-medium hover:underline">
                        {job.post.title}
                      </Link>
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {job.idempotencyKey}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 space-y-1">
                      <div className="flex flex-wrap gap-1">
                        <PlatformBadge platform={job.platform} />
                        <ProviderBadge provider={job.provider} />
                      </div>
                      {job.socialAccount && (
                        <p className="text-xs text-muted-foreground">{job.socialAccount.accountHandle}</p>
                      )}
                    </td>
                    <td className="py-3.5 pr-4">
                      <PublishStatusBadge status={job.status} />
                      {job.lastError && (
                        <p className="text-xs text-destructive mt-1 max-w-xs">{job.lastError}</p>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-xs">
                      {job.attemptsMade} / {job.maxAttempts}
                      {job.attempts.length > 0 && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Last: {job.attempts[0].status} ({job.attempts[0].durationMs ?? 0}ms)
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-mono">
                      {job.externalPostId || "—"}
                    </td>
                    <td className="py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(job.completedAt || job.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
