"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PlatformBadge } from "@/components/posts/status-badges";

interface GeneratedResult {
  title: string;
  caption: string;
  hashtags: string[];
  cta: string;
  suggestedPostingTime: string;
  platformNotes: string;
  clarificationNeeded: string[];
  model: string;
}

export default function AiGeneratorPage() {
  const router = useRouter();
  const [businessId, setBusinessId] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [tone, setTone] = useState("Professional & Engaging");
  const [platform, setPlatform] = useState<"FACEBOOK" | "INSTAGRAM">("INSTAGRAM");
  const [topic, setTopic] = useState("");
  const [keywords, setKeywords] = useState("");
  const [campaignObjective, setCampaignObjective] = useState("Brand awareness and community engagement");

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedResult | null>(null);
  const [claimWarnings, setClaimWarnings] = useState<string[]>([]);

  // Editable draft fields
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editHashtags, setEditHashtags] = useState("");
  const [editCta, setEditCta] = useState("");
  const [editSuggestedTime, setEditSuggestedTime] = useState("");

  useEffect(() => {
    async function loadBusinessDefaults() {
      try {
        const res = await fetch("/api/businesses");
        if (!res.ok) return;
        const data = await res.json();
        const biz = data.businesses?.[0];
        if (biz) {
          setBusinessId(biz.id);
          setBusinessName(biz.name);
          setIndustry(biz.industry);
          setBusinessDescription(biz.description);
          setTargetAudience(biz.targetAudience || "Local customers and online community");
          setTone(biz.defaultTone || "Professional & Engaging");
        }
      } catch {
        // Non-fatal
      }
    }
    loadBusinessDefaults();
  }, []);

  async function handleGenerate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setGenerating(true);
    setAiError(null);

    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          businessDescription,
          industry,
          topic,
          targetAudience,
          tone,
          platform,
          keywords,
          campaignObjective
        })
      });
      const data = await res.json();

      if (!res.ok) {
        const message = data.error?.message || "Gemini AI service returned an error.";
        setAiError(message);
        toast.error(message);
        return;
      }

      const result = data.generated as GeneratedResult;
      setGenerated(result);
      setClaimWarnings(data.claimWarnings || []);
      setEditTitle(result.title);
      setEditCaption(result.caption);
      setEditHashtags(result.hashtags.join(" "));
      setEditCta(result.cta);
      setEditSuggestedTime(result.suggestedPostingTime);
      toast.success(`Generated ${platform} draft using ${result.model}`);
    } catch {
      const msg = "Network error communicating with AI generation endpoint.";
      setAiError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  }

  function parseHashtags(raw: string): string[] {
    return raw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));
  }

  function validateBeforeSave(): string | null {
    if (!editTitle.trim() || editTitle.trim().length < 3) {
      return "Post title must be at least 3 characters.";
    }
    if (!editCaption.trim() || editCaption.trim().length < 10) {
      return "Caption must be at least 10 characters.";
    }
    if (platform === "INSTAGRAM" && editCaption.length > 2200) {
      return "Instagram captions cannot exceed 2,200 characters.";
    }
    if (!editCta.trim() || editCta.trim().length < 2) {
      return "Call-to-action (CTA) is required.";
    }
    return null;
  }

  async function handleSavePost(submitForApproval: boolean) {
    const validationError = validateBeforeSave();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: businessId || undefined,
          title: editTitle,
          platform,
          topic,
          tone,
          caption: editCaption,
          hashtags: parseHashtags(editHashtags),
          cta: editCta,
          suggestedPostingTime: editSuggestedTime,
          targetAudience,
          keywords,
          campaignObjective,
          aiGenerated: Boolean(generated),
          aiModel: generated?.model ?? null,
          submitForApproval
        })
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to save post");
        return;
      }

      if (data.claimWarnings?.length > 0) {
        toast.warning("Saved with factual-claim advisories — review warnings in the editor.");
      } else {
        toast.success(submitForApproval ? "Saved and submitted for approval!" : "Draft saved!");
      }

      router.push(`/editor/${data.post.id}`);
    } catch {
      toast.error("Failed to save draft");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyAll() {
    const fullText = [editCaption, "", editCta, "", editHashtags].filter(Boolean).join("\n");
    await navigator.clipboard.writeText(fullText);
    toast.success("Caption, CTA, and hashtags copied to clipboard");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Content Generator</h1>
        <p className="text-sm text-muted-foreground">
          Powered by server-side Google Gemini API with strict factual grounding and claim verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Form */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Campaign Brief
            </CardTitle>
            <CardDescription>
              Only facts supplied below are used by Gemini. Never invents awards, stats, or guarantees.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="businessName">Business Name</Label>
                  <Input
                    id="businessName"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="industry">Industry</Label>
                  <Input
                    id="industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="businessDescription">Factual Business Description</Label>
                <Textarea
                  id="businessDescription"
                  rows={3}
                  value={businessDescription}
                  onChange={(e) => setBusinessDescription(e.target.value)}
                  placeholder="Describe verified products, services, location, and offerings..."
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Target Platform</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["FACEBOOK", "INSTAGRAM"] as const).map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setPlatform(plat)}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                        platform === plat
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-input hover:bg-muted"
                      }`}
                    >
                      {plat === "FACEBOOK" ? "Facebook Page" : "Instagram Feed"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="topic">Content Topic</Label>
                <Input
                  id="topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Seasonal cold brew tasting flight"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="targetAudience">Target Audience</Label>
                  <Input
                    id="targetAudience"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tone">Preferred Tone</Label>
                  <Input
                    id="tone"
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    placeholder="Warm, Direct, Educational"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="keywords">Optional Keywords</Label>
                  <Input
                    id="keywords"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="coffee, local, weekend"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="objective">Campaign Objective</Label>
                  <Input
                    id="objective"
                    value={campaignObjective}
                    onChange={(e) => setCampaignObjective(e.target.value)}
                    placeholder="In-store visits, comments"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={generating}>
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating with Gemini AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Platform Content
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Output & Editable Workspace */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Generated Draft & Validation</CardTitle>
              <CardDescription>
                Review, edit, validate, copy, or save directly into the Approval Workflow.
              </CardDescription>
            </div>
            <PlatformBadge platform={platform} />
          </CardHeader>
          <CardContent className="space-y-4">
            {aiError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sm text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  AI Generation Unavailable
                </div>
                <p className="text-xs text-destructive/90">{aiError}</p>
                <Button size="sm" variant="outline" onClick={() => handleGenerate()} disabled={generating}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Gemini Request
                </Button>
              </div>
            )}

            {!generated && !aiError && !generating && (
              <div className="rounded-xl border border-dashed py-14 px-6 text-center space-y-3">
                <Sparkles className="h-8 w-8 mx-auto text-primary/70" />
                <p className="text-sm font-medium">Fill out the campaign brief to generate real Gemini copy</p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  SocialPilot AI never fakes AI output. If Gemini is not configured, you will see an explicit server error and can still compose drafts in the Content Editor.
                </p>
              </div>
            )}

            {generating && (
              <div className="py-16 flex flex-col items-center justify-center space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Calling Gemini API securely from the server...</p>
              </div>
            )}

            {generated && !generating && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
                  <div className="flex items-center gap-2 text-xs">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <span>Model: <strong>{generated.model}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleGenerate()}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleCopyAll}>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                  </div>
                </div>

                {claimWarnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Claim Safety Advisory
                    </p>
                    {claimWarnings.map((w, idx) => (
                      <p key={idx} className="text-xs text-amber-800/90 dark:text-amber-300/90">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}

                {generated.clarificationNeeded.length > 0 && (
                  <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 space-y-1">
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                      AI Clarification Suggestions (Optional Details to Supply)
                    </p>
                    {generated.clarificationNeeded.map((item, idx) => (
                      <p key={idx} className="text-xs text-blue-700/90 dark:text-blue-300/90">
                        • {item}
                      </p>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="editTitle">Post Title</Label>
                  <Input
                    id="editTitle"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="editCaption">Caption</Label>
                    <span className="text-[11px] text-muted-foreground">
                      {editCaption.length} / {platform === "INSTAGRAM" ? "2,200" : "5,000"} chars
                    </span>
                  </div>
                  <Textarea
                    id="editCaption"
                    rows={6}
                    value={editCaption}
                    onChange={(e) => setEditCaption(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="editCta">Call-to-Action (CTA)</Label>
                  <Input
                    id="editCta"
                    value={editCta}
                    onChange={(e) => setEditCta(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="editHashtags">Hashtags</Label>
                    <Input
                      id="editHashtags"
                      value={editHashtags}
                      onChange={(e) => setEditHashtags(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="editSuggestedTime">Suggested Posting Time</Label>
                    <Input
                      id="editSuggestedTime"
                      value={editSuggestedTime}
                      onChange={(e) => setEditSuggestedTime(e.target.value)}
                    />
                  </div>
                </div>

                {generated.platformNotes && (
                  <div className="flex items-start gap-2 text-xs text-muted-foreground rounded-lg border p-2.5">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>{generated.platformNotes}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => handleSavePost(false)}
                  >
                    <Save className="h-4 w-4" />
                    Save as Draft
                  </Button>
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSavePost(true)}
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Save & Submit for Approval
                  </Button>
                  <Badge variant="outline" className="ml-auto">
                    Requires Approval Before Publishing
                  </Badge>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
