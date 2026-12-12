"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CheckCircle2,
  Edit3,
  ShieldCheck,
  XCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { PlatformBadge, PostStatusBadge } from "@/components/posts/status-badges";
import { formatDateTime } from "@/lib/utils";

interface PostRecord {
  id: string;
  title: string;
  platform: string;
  caption: string;
  hashtags: string[];
  cta: string;
  status: string;
  currentVersion: number;
  rejectionReason: string | null;
  updatedAt: string;
}

export default function ApprovalCenterPage() {
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"REVIEW_QUEUE" | "APPROVED" | "REJECTED">("REVIEW_QUEUE");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PostRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/posts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPosts(data.posts || []);
    } catch {
      toast.error("Could not load approval queue");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  async function handleApprove(postId: string) {
    setBusyId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Approval failed");
        return;
      }
      toast.success("Post approved! Ready for scheduling or publishing.");
      await loadPosts();
    } catch {
      toast.error("Network error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectConfirm() {
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      const res = await fetch(`/api/posts/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectReason })
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Rejection failed");
        return;
      }
      toast.success("Post rejected with feedback");
      setRejectTarget(null);
      setRejectReason("");
      await loadPosts();
    } catch {
      toast.error("Network error");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = posts.filter((p) => {
    if (tab === "REVIEW_QUEUE") {
      return p.status === "PENDING_APPROVAL" || p.status === "EDITED" || p.status === "DRAFT";
    }
    if (tab === "APPROVED") return p.status === "APPROVED";
    return p.status === "REJECTED";
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Approval Center</h1>
          <p className="text-sm text-muted-foreground">
            Enforces explicit editorial sign-off. Edited posts automatically lose prior approval.
          </p>
        </div>
        <div className="flex rounded-lg border bg-card p-1 gap-1">
          {[
            { id: "REVIEW_QUEUE", label: "Needs Review" },
            { id: "APPROVED", label: "Approved" },
            { id: "REJECTED", label: "Rejected" }
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <ShieldCheck className="h-8 w-8 mx-auto text-emerald-500" />
            <p className="font-medium">No posts in this approval view</p>
            <p className="text-sm text-muted-foreground">
              Switch tabs or generate new content to review.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((post) => (
            <Card key={post.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>{post.title}</CardTitle>
                    <CardDescription>
                      Version {post.currentVersion} · Updated {formatDateTime(post.updatedAt)}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <PlatformBadge platform={post.platform} />
                    <PostStatusBadge status={post.status} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-muted/40 p-3.5 text-sm space-y-2">
                  <p className="whitespace-pre-wrap">{post.caption}</p>
                  <p className="text-xs font-medium text-primary">CTA: {post.cta}</p>
                  {post.hashtags.length > 0 && (
                    <p className="text-xs text-muted-foreground">{post.hashtags.join(" ")}</p>
                  )}
                </div>

                {post.rejectionReason && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                    Rejection reason: {post.rejectionReason}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/editor/${post.id}`}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit & History
                    </Link>
                  </Button>
                  {post.status !== "REJECTED" && (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={busyId === post.id}
                      onClick={() => setRejectTarget(post)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  )}
                  {post.status !== "APPROVED" && (
                    <Button
                      variant="success"
                      size="sm"
                      disabled={busyId === post.id}
                      onClick={() => handleApprove(post.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject &ldquo;{rejectTarget?.title}&rdquo;</DialogTitle>
            <DialogDescription>
              Explain what changes are required before this post can be approved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="centerRejectReason">Rejection Reason</Label>
            <Textarea
              id="centerRejectReason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (min 5 characters)..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={rejectReason.trim().length < 5 || busyId !== null}
              onClick={handleRejectConfirm}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
