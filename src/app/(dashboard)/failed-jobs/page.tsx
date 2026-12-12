"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformBadge, ProviderBadge, PublishStatusBadge } from "@/components/posts/status-badges";
import { formatDateTime } from "@/lib/utils";

interface FailedJob {
  id: string;
  idempotencyKey: string;
  platform: string;
  provider: string;
  status: string;
  attemptsMade: number;
  maxAttempts: number;
  lastError: string | null;
  updatedAt: string;
  post: {
    id: string;
    title: string;
    status: string;
  };
  attempts: Array<{
    id: string;
    attemptNumber: number;
    status: string;
    errorMessage: string | null;
    durationMs: number | null;
    startedAt: string;
  }>;
}

export default function FailedJobsPage() {
  const [jobs, setJobs] = useState<FailedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadFailedJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs?status=FAILED", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setJobs(data.jobs || []);
    } catch {
      toast.error("Could not load failed jobs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFailedJobs();
  }, [loadFailedJobs]);

  async function handleRetry(jobId: string) {
    setRetryingId(jobId);
    try {
      const res = await fetch(`/api/jobs/${jobId}/retry`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Retry failed");
        return;
      }
      toast.success("Job re-queued into BullMQ for background retry!");
      await loadFailedJobs();
    } catch {
      toast.error("Network error");
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Failed Jobs</h1>
          <p className="text-sm text-muted-foreground">
            Inspect failed BullMQ publishing attempts, error diagnostics, and trigger safe retries.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadFailedJobs}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <CheckCircle2 className="h-9 w-9 mx-auto text-emerald-500" />
            <p className="font-semibold">All publishing queues healthy</p>
            <p className="text-sm text-muted-foreground">No failed background jobs require attention.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <Card key={job.id} className="border-destructive/30">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                      <Link href={`/editor/${job.post.id}`} className="hover:underline">
                        {job.post.title}
                      </Link>
                    </CardTitle>
                    <CardDescription>
                      Idempotency Key: <code>{job.idempotencyKey}</code> · Last updated{" "}
                      {formatDateTime(job.updatedAt)}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <PlatformBadge platform={job.platform} />
                    <ProviderBadge provider={job.provider} />
                    <PublishStatusBadge status={job.status} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-destructive/10 border border-destructive/25 p-3 text-xs text-destructive">
                  <strong>Last Error:</strong> {job.lastError || "Unknown worker error"}
                </div>

                {job.attempts.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Attempt History ({job.attempts.length})
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {job.attempts.map((att) => (
                        <div key={att.id} className="rounded-md border p-2.5 text-xs">
                          <div className="flex items-center justify-between font-medium">
                            <span>Attempt #{att.attemptNumber} — {att.status}</span>
                            <span className="text-muted-foreground">{att.durationMs ?? 0}ms</span>
                          </div>
                          {att.errorMessage && (
                            <p className="text-destructive mt-1">{att.errorMessage}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/editor/${job.post.id}`}>Inspect Post</Link>
                  </Button>
                  <Button
                    size="sm"
                    disabled={retryingId === job.id || job.post.status !== "APPROVED"}
                    onClick={() => handleRetry(job.id)}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retryingId === job.id ? "animate-spin" : ""}`} />
                    Retry Publishing Job
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
