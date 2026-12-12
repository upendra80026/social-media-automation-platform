"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Copy,
  History,
  Loader2,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  XCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  PlatformBadge,
  PostStatusBadge,
  ProviderBadge,
  PublishStatusBadge
} from "@/components/posts/status-badges";
import { formatDateTime } from "@/lib/utils";

interface PostDetail {
  id: string;
  title: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  socialAccountId: string | null;
  topic: string;
  tone: string;
  caption: string;
  hashtags: string[];
  cta: string;
  suggestedPostingTime: string | null;
  status: string;
  publishStatus: string;
  currentVersion: number;
  approvedAt: string | null;
  approvedBy?: { name: string; email: string } | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  scheduledFor: string | null;
  publishedAt: string | null;
  aiGenerated: boolean;
  aiModel: string | null;
  versions: Array<{
    id: string;
    versionNumber: number;
    caption: string;
    cta: string;
    hashtags: string[];
    changeSummary: string | null;
    createdAt: string;
    editedBy: { name: string };
  }>;
  approvals: Array<{
    id: string;
    versionNumber: number;
    decision: string;
    reason: string | null;
    createdAt: string;
    reviewer: { name: string; email: string };
  }>;
  publishingJobs: Array<{
    id: string;
    idempotencyKey: string;
    platform: string;
    provider: string;
    status: string;
    attemptsMade: number;
    maxAttempts: number;
    lastError: string | null;
    externalPostId: string | null;
    scheduledFor: string | null;
    completedAt: string | null;
    createdAt: string;
    attempts: Array<{
      id: string;
      attemptNumber: number;
      status: string;
      errorMessage: string | null;
      durationMs: number | null;
      startedAt: string;
    }>;
  }>;
}

export default function PostEditorDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const postId = params.id;

  const [post, setPost] = useState<PostDetail | null>(null);
  const [claimWarnings, setClaimWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Editable Fields
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<"FACEBOOK" | "INSTAGRAM">("FACEBOOK");
  const [caption, setCaption] = useState("");
  const [cta, setCta] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [suggestedPostingTime, setSuggestedPostingTime] = useState("");
  const [changeSummary, setChangeSummary] = useState("");

  // Schedule Input
  const [scheduleDateTime, setScheduleDateTime] = useState("");

  // Reject Modal
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const loadPost = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/posts/${postId}`, { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error?.message || "Failed to load post");
      }
      const data = await res.json();
      const p = data.post as PostDetail;
      setPost(p);
      setClaimWarnings(data.claimWarnings || []);
      setTitle(p.title);
      setPlatform(p.platform);
      setCaption(p.caption);
      setCta(p.cta);
      setHashtags(p.hashtags.join(" "));
      setSuggestedPostingTime(p.suggestedPostingTime || "");

      const defaultSched = new Date(Date.now() + 60 * 60 * 1000);
      const localIso = new Date(defaultSched.getTime() - defaultSched.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setScheduleDateTime(localIso);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load post");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  async function handleSaveEdits(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedTags = hashtags
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`));

      const res = await fetch(`/api/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          platform,
          caption,
          cta,
          hashtags: parsedTags,
          suggestedPostingTime: suggestedPostingTime || null,
          changeSummary: changeSummary || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to save edits");
        return;
      }

      if (data.approvalInvalidated) {
        toast.warning("Post edited after approval: previous approval invalidated. Re-approval required.");
      } else {
        toast.success("Post edits saved");
      }
      setChangeSummary("");
      await loadPost();
    } catch {
      toast.error("Error saving changes");
    } finally {
      setSaving(false);
    }
  }

  async function runWorkflowAction(endpoint: string, payload?: unknown, successMsg?: string) {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/posts/${postId}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : "{}"
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || `Action failed`);
        return false;
      }
      toast.success(successMsg || "Action completed");
      await loadPost();
      return true;
    } catch {
      toast.error("Network error during action");
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSchedule() {
    if (!scheduleDateTime) {
      toast.error("Select a future date and time");
      return;
    }
    const iso = new Date(scheduleDateTime).toISOString();
    await runWorkflowAction(
      "schedule",
      { scheduledFor: iso },
      "Approved post scheduled via BullMQ background queue!"
    );
  }

  async function handleRetryJob(jobId: string) {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/retry`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not retry job");
        return;
      }
      toast.success("Job re-queued for publishing");
      await loadPost();
    } catch {
      toast.error("Network error");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDelete() {
    if (!confirm("Delete this post draft permanently?")) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not delete post");
        return;
      }
      toast.success("Post deleted");
      router.push("/editor");
    } catch {
      toast.error("Failed to delete post");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCopy() {
    await navigator.clipboard.writeText([caption, "", cta, "", hashtags].filter(Boolean).join("\n"));
    toast.success("Copied full post content");
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (!post) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <p className="font-semibold">Post not found</p>
          <Button asChild variant="outline">
            <Link href="/editor">Back to Content Editor</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isPublished = post.publishStatus === "PUBLISHED";
  const isApproved = post.status === "APPROVED";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/editor"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Posts
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{post.title}</h1>
            <PlatformBadge platform={post.platform} />
            <PostStatusBadge status={post.status} />
            <PublishStatusBadge status={post.publishStatus} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy}>
            <Copy className="h-3.5 w-3.5" />
            Copy
          </Button>
          {!isPublished && (
            <Button variant="destructive" size="sm" onClick={handleDelete} disabled={actionBusy}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* Critical Approval Rule Banner */}
      {!isApproved && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              Publishing Locked — Explicit Approval Required
            </p>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5">
              Current status is <strong>{post.status}</strong>. Backend policy prevents scheduling or publishing any unapproved post.
              {post.rejectionReason && (
                <span className="block mt-1 font-medium text-destructive">
                  Last rejection reason: {post.rejectionReason}
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {isApproved && !isPublished && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs text-blue-800 dark:text-blue-300">
          <strong>Editorial Notice:</strong> This post is currently <strong>Approved</strong> (v{post.currentVersion}). Saving any content edit below will automatically invalidate this approval and set the post to <strong>Edited</strong>, requiring re-approval before publishing.
        </div>
      )}

      {claimWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1">
          <p className="text-xs font-semibold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Unsupported Claim Advisory
          </p>
          {claimWarnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-800/90 dark:text-amber-300/90">
              • {w}
            </p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Content Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Post Content (Version {post.currentVersion})</CardTitle>
            <CardDescription>
              {isPublished
                ? "Published posts are immutable for audit integrity."
                : "Edit caption, hashtags, CTA, or platform and save a new version."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveEdits} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={isPublished}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="platform">Platform</Label>
                  <select
                    id="platform"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as "FACEBOOK" | "INSTAGRAM")}
                    disabled={isPublished}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="FACEBOOK">Facebook</option>
                    <option value="INSTAGRAM">Instagram</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="caption">Caption</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {caption.length} / {platform === "INSTAGRAM" ? "2,200" : "5,000"} chars
                  </span>
                </div>
                <Textarea
                  id="caption"
                  rows={6}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  disabled={isPublished}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cta">Call-to-Action (CTA)</Label>
                <Input
                  id="cta"
                  value={cta}
                  onChange={(e) => setCta(e.target.value)}
                  disabled={isPublished}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="hashtags">Hashtags</Label>
                  <Input
                    id="hashtags"
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    disabled={isPublished}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="suggestedTime">Suggested Posting Time</Label>
                  <Input
                    id="suggestedTime"
                    value={suggestedPostingTime}
                    onChange={(e) => setSuggestedPostingTime(e.target.value)}
                    disabled={isPublished}
                  />
                </div>
              </div>

              {!isPublished && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="changeSummary">Version Change Note (Optional)</Label>
                    <Input
                      id="changeSummary"
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                      placeholder="e.g., Clarified product hours and tightened CTA"
                    />
                  </div>
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save New Version
                  </Button>
                </>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Right: Approval & Publishing Controls */}
        <div className="lg:col-span-5 space-y-6">
          {/* Approval Controls */}
          <Card>
            <CardHeader>
              <CardTitle>Approval Workflow</CardTitle>
              <CardDescription>
                {post.approvedBy
                  ? `Approved by ${post.approvedBy.name} on ${formatDateTime(post.approvedAt)}`
                  : "Submit, approve, or reject with reason."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {!isPublished && post.status !== "PENDING_APPROVAL" && post.status !== "APPROVED" && (
                <Button
                  variant="outline"
                  disabled={actionBusy}
                  onClick={() => runWorkflowAction("submit", {}, "Submitted for approval")}
                >
                  Submit for Approval
                </Button>
              )}

              {!isPublished && post.status !== "APPROVED" && (
                <Button
                  variant="success"
                  disabled={actionBusy}
                  onClick={() => runWorkflowAction("approve", {}, "Post approved for publishing!")}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve Post
                </Button>
              )}

              {!isPublished && post.status !== "REJECTED" && (
                <Button
                  variant="destructive"
                  disabled={actionBusy}
                  onClick={() => setRejectOpen(true)}
                >
                  <XCircle className="h-4 w-4" />
                  Reject with Reason
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Publishing & Scheduling Controls */}
          <Card>
            <CardHeader>
              <CardTitle>Publishing & Scheduling</CardTitle>
              <CardDescription>
                Dispatches idempotent jobs to Redis + BullMQ workers.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isPublished ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                  Published on {formatDateTime(post.publishedAt)}.
                </div>
              ) : (
                <>
                  <Button
                    className="w-full"
                    disabled={!isApproved || actionBusy || post.publishStatus === "QUEUED" || post.publishStatus === "PROCESSING"}
                    onClick={() =>
                      runWorkflowAction("publish", {}, "Publishing job queued in BullMQ!")
                    }
                  >
                    <Send className="h-4 w-4" />
                    Publish Immediately
                  </Button>

                  <div className="space-y-2 pt-2 border-t">
                    <Label htmlFor="scheduleAt">Schedule for Future Date & Time</Label>
                    <div className="flex gap-2">
                      <Input
                        id="scheduleAt"
                        type="datetime-local"
                        value={scheduleDateTime}
                        onChange={(e) => setScheduleDateTime(e.target.value)}
                        disabled={!isApproved}
                      />
                      <Button
                        variant="outline"
                        disabled={!isApproved || actionBusy}
                        onClick={handleSchedule}
                      >
                        <CalendarClock className="h-4 w-4" />
                        Schedule
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Publishing Jobs & Attempts */}
          <Card>
            <CardHeader>
              <CardTitle>Publishing Jobs ({post.publishingJobs.length})</CardTitle>
              <CardDescription>Idempotency keys, provider status & retry attempts</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {post.publishingJobs.length === 0 ? (
                <p className="text-xs text-muted-foreground">No publishing jobs queued yet.</p>
              ) : (
                post.publishingJobs.map((job) => (
                  <div key={job.id} className="rounded-lg border p-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <PublishStatusBadge status={job.status} />
                      <ProviderBadge provider={job.provider} />
                    </div>
                    <p className="text-muted-foreground font-mono text-[11px] break-all">
                      Key: {job.idempotencyKey}
                    </p>
                    {job.externalPostId && (
                      <p className="text-emerald-600 dark:text-emerald-400 font-medium">
                        Simulated/External ID: {job.externalPostId}
                      </p>
                    )}
                    {job.lastError && <p className="text-destructive">{job.lastError}</p>}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-muted-foreground">
                        Attempts: {job.attemptsMade}/{job.maxAttempts}
                      </span>
                      {job.status === "FAILED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actionBusy}
                          onClick={() => handleRetryJob(job.id)}
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Audit Trails: Versions & Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4" />
              Approval History ({post.approvals.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {post.approvals.length === 0 ? (
              <p className="text-xs text-muted-foreground">No approval events recorded yet.</p>
            ) : (
              post.approvals.map((app) => (
                <div key={app.id} className="rounded-lg border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {app.decision} (v{app.versionNumber})
                    </span>
                    <span className="text-muted-foreground">{formatDateTime(app.createdAt)}</span>
                  </div>
                  <p className="text-muted-foreground">By {app.reviewer.name}</p>
                  {app.reason && <p className="text-foreground">{app.reason}</p>}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Version History ({post.versions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {post.versions.map((ver) => (
              <div key={ver.id} className="rounded-lg border p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Version {ver.versionNumber}</span>
                  <span className="text-muted-foreground">{formatDateTime(ver.createdAt)}</span>
                </div>
                <p className="text-muted-foreground">
                  Edited by {ver.editedBy.name} · {ver.changeSummary || "Content snapshot"}
                </p>
                <p className="line-clamp-2 text-foreground/90">{ver.caption}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Reject Reason Modal */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Post</DialogTitle>
            <DialogDescription>
              Provide a clear reason so the author knows what must be revised before re-submitting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="rejectReason">Rejection Reason</Label>
            <Textarea
              id="rejectReason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Unsupported percentage claim; please align with business description."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={actionBusy || rejectReason.trim().length < 5}
              onClick={async () => {
                const ok = await runWorkflowAction(
                  "reject",
                  { reason: rejectReason },
                  "Post rejected with feedback"
                );
                if (ok) {
                  setRejectOpen(false);
                  setRejectReason("");
                }
              }}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
