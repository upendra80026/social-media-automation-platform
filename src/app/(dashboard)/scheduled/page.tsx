"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarClock, Clock, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformBadge, PostStatusBadge, PublishStatusBadge } from "@/components/posts/status-badges";
import { formatDateTime } from "@/lib/utils";

interface PostItem {
  id: string;
  title: string;
  platform: string;
  status: string;
  publishStatus: string;
  scheduledFor: string | null;
  caption: string;
}

export default function ScheduledPostsPage() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/posts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPosts(data.posts || []);
    } catch {
      toast.error("Could not load scheduled posts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  async function handleCancelSchedule(postId: string) {
    setBusyId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/schedule`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not cancel schedule");
        return;
      }
      toast.success("Scheduled job cancelled");
      await loadPosts();
    } catch {
      toast.error("Network error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleScheduleApproved(postId: string) {
    const dt = scheduleInputs[postId];
    if (!dt) {
      toast.error("Pick a future date and time first");
      return;
    }
    setBusyId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledFor: new Date(dt).toISOString() })
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to schedule post");
        return;
      }
      toast.success("Post scheduled via Redis + BullMQ");
      await loadPosts();
    } catch {
      toast.error("Network error");
    } finally {
      setBusyId(null);
    }
  }

  const scheduled = posts.filter((p) => p.publishStatus === "SCHEDULED" || p.publishStatus === "QUEUED");
  const readyToSchedule = posts.filter(
    (p) => p.status === "APPROVED" && (p.publishStatus === "IDLE" || p.publishStatus === "FAILED")
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Scheduled Posts</h1>
        <p className="text-sm text-muted-foreground">
          Manage delayed BullMQ jobs and schedule approved posts for future publishing.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                Active Scheduled & Queued Posts ({scheduled.length})
              </CardTitle>
              <CardDescription>
                Jobs waiting in Redis to execute automatically at their scheduled timestamp.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {scheduled.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No posts currently scheduled.
                </p>
              ) : (
                <div className="space-y-3">
                  {scheduled.map((post) => (
                    <div
                      key={post.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/editor/${post.id}`} className="font-semibold hover:underline">
                            {post.title}
                          </Link>
                          <PlatformBadge platform={post.platform} />
                          <PublishStatusBadge status={post.publishStatus} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Scheduled for: <strong>{formatDateTime(post.scheduledFor)}</strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/editor/${post.id}`}>View</Link>
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={busyId === post.id}
                          onClick={() => handleCancelSchedule(post.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Cancel Schedule
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Send className="h-4 w-4 text-emerald-500" />
                Approved & Ready to Schedule ({readyToSchedule.length})
              </CardTitle>
              <CardDescription>
                Only explicitly approved posts appear here. Unapproved posts cannot be scheduled.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {readyToSchedule.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No approved unscheduled posts waiting. Visit the Approval Center to approve drafts.
                </p>
              ) : (
                <div className="space-y-3">
                  {readyToSchedule.map((post) => (
                    <div
                      key={post.id}
                      className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border p-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/editor/${post.id}`} className="font-semibold hover:underline">
                            {post.title}
                          </Link>
                          <PlatformBadge platform={post.platform} />
                          <PostStatusBadge status={post.status} />
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-1">{post.caption}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Input
                          type="datetime-local"
                          className="w-auto"
                          value={scheduleInputs[post.id] || ""}
                          onChange={(e) =>
                            setScheduleInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                        />
                        <Button
                          size="sm"
                          disabled={busyId === post.id}
                          onClick={() => handleScheduleApproved(post.id)}
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          Schedule
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
