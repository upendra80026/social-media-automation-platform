"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Edit3,
  FilePlus2,
  Loader2,
  Search,
  Sparkles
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
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog";
import { PlatformBadge, PostStatusBadge, PublishStatusBadge } from "@/components/posts/status-badges";
import { formatDateTime, truncate } from "@/lib/utils";

interface PostSummary {
  id: string;
  title: string;
  platform: string;
  topic: string;
  caption: string;
  status: string;
  publishStatus: string;
  currentVersion: number;
  updatedAt: string;
  scheduledFor: string | null;
}

export default function EditorListPage() {
  const router = useRouter();
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [platformFilter, setPlatformFilter] = useState("ALL");

  // New Post Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPlatform, setNewPlatform] = useState<"FACEBOOK" | "INSTAGRAM">("FACEBOOK");
  const [newTopic, setNewTopic] = useState("");
  const [newTone, setNewTone] = useState("Professional");
  const [newCaption, setNewCaption] = useState("");
  const [newCta, setNewCta] = useState("");
  const [newHashtags, setNewHashtags] = useState("");

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (platformFilter !== "ALL") params.set("platform", platformFilter);
      if (search.trim()) params.set("q", search.trim());

      const res = await fetch(`/api/posts?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch posts");
      const data = await res.json();
      setPosts(data.posts || []);
    } catch {
      toast.error("Could not load posts");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, platformFilter, search]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const hashtags = newHashtags
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`));

      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          platform: newPlatform,
          topic: newTopic,
          tone: newTone,
          caption: newCaption,
          cta: newCta,
          hashtags,
          submitForApproval: false
        })
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not create post");
        return;
      }
      toast.success("Post draft created");
      setCreateOpen(false);
      router.push(`/editor/${data.post.id}`);
    } catch {
      toast.error("Failed to create post");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Content Editor</h1>
          <p className="text-sm text-muted-foreground">
            Create, refine, version-track, and prepare social posts for approval.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/generate">
              <Sparkles className="h-4 w-4" />
              Generate with AI
            </Link>
          </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <FilePlus2 className="h-4 w-4" />
                New Manual Post
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Create New Post Draft</DialogTitle>
                <DialogDescription>
                  Posts start in Draft status and must be explicitly approved before publishing.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreatePost} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="newTitle">Title</Label>
                    <Input
                      id="newTitle"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Product Tip Tuesday"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="newPlatform">Platform</Label>
                    <select
                      id="newPlatform"
                      value={newPlatform}
                      onChange={(e) => setNewPlatform(e.target.value as "FACEBOOK" | "INSTAGRAM")}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    >
                      <option value="FACEBOOK">Facebook</option>
                      <option value="INSTAGRAM">Instagram</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="newTopic">Topic</Label>
                    <Input
                      id="newTopic"
                      value={newTopic}
                      onChange={(e) => setNewTopic(e.target.value)}
                      placeholder="Weekly behind the scenes"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="newTone">Tone</Label>
                    <Input
                      id="newTone"
                      value={newTone}
                      onChange={(e) => setNewTone(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newCaption">Caption</Label>
                  <Textarea
                    id="newCaption"
                    rows={4}
                    value={newCaption}
                    onChange={(e) => setNewCaption(e.target.value)}
                    placeholder="Write factual, engaging copy..."
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newCta">Call-to-Action</Label>
                  <Input
                    id="newCta"
                    value={newCta}
                    onChange={(e) => setNewCta(e.target.value)}
                    placeholder="Visit our website or drop a comment below."
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newHashtags">Hashtags (space or comma separated)</Label>
                  <Input
                    id="newHashtags"
                    value={newHashtags}
                    onChange={(e) => setNewHashtags(e.target.value)}
                    placeholder="#SocialPilot #SmallBusiness"
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={creating}>
                    {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Draft
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search posts by title, caption, or topic..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            aria-label="Filter by approval status"
          >
            <option value="ALL">All Approval Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="EDITED">Edited</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            aria-label="Filter by platform"
          >
            <option value="ALL">All Platforms</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="INSTAGRAM">Instagram</option>
          </select>
        </CardContent>
      </Card>

      {/* Posts Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Edit3 className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="font-medium">No posts match your filters</p>
            <p className="text-sm text-muted-foreground">
              Generate a post with Gemini AI or create a manual draft to get started.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {posts.map((post) => (
            <Card key={post.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <CardTitle className="truncate">{post.title}</CardTitle>
                    <CardDescription className="truncate">
                      v{post.currentVersion} · Updated {formatDateTime(post.updatedAt)}
                    </CardDescription>
                  </div>
                  <PlatformBadge platform={post.platform} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground line-clamp-3">{truncate(post.caption, 180)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                  <div className="flex flex-wrap gap-1.5">
                    <PostStatusBadge status={post.status} />
                    <PublishStatusBadge status={post.publishStatus} />
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/editor/${post.id}`}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Open Editor
                    </Link>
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
