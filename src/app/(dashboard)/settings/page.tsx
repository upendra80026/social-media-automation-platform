"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Building2, Loader2, Plus, Save, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformBadge, ProviderBadge } from "@/components/posts/status-badges";

interface Business {
  id: string;
  name: string;
  industry: string;
  description: string;
  targetAudience: string;
  defaultTone: string;
  website: string | null;
}

interface SocialAccount {
  id: string;
  businessId: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  accountName: string;
  accountHandle: string;
  providerType: "MOCK" | "META";
  isConnected: boolean;
}

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [savingBiz, setSavingBiz] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);

  const [business, setBusiness] = useState<Business | null>(null);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);

  // Business form
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [description, setDescription] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [defaultTone, setDefaultTone] = useState("");
  const [website, setWebsite] = useState("");

  // Add account form
  const [newPlatform, setNewPlatform] = useState<"FACEBOOK" | "INSTAGRAM">("FACEBOOK");
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountHandle, setNewAccountHandle] = useState("");
  const [newProvider, setNewProvider] = useState<"MOCK" | "META">("MOCK");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [bizRes, accRes] = await Promise.all([
        fetch("/api/businesses", { cache: "no-store" }),
        fetch("/api/social-accounts", { cache: "no-store" })
      ]);
      if (bizRes.ok) {
        const bizData = await bizRes.json();
        const b = bizData.businesses?.[0] as Business | undefined;
        if (b) {
          setBusiness(b);
          setName(b.name);
          setIndustry(b.industry);
          setDescription(b.description);
          setTargetAudience(b.targetAudience || "");
          setDefaultTone(b.defaultTone || "Professional");
          setWebsite(b.website || "");
        }
      }
      if (accRes.ok) {
        const accData = await accRes.json();
        setAccounts(accData.accounts || []);
      }
    } catch {
      toast.error("Failed to load workspace settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSaveBusiness(e: React.FormEvent) {
    e.preventDefault();
    if (!business) return;
    setSavingBiz(true);
    try {
      const res = await fetch("/api/businesses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: business.id,
          name,
          industry,
          description,
          targetAudience,
          defaultTone,
          website
        })
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to update business profile");
        return;
      }
      toast.success("Business profile saved! AI generator defaults updated.");
      await loadSettings();
    } catch {
      toast.error("Network error");
    } finally {
      setSavingBiz(false);
    }
  }

  async function handleToggleAccount(acc: SocialAccount) {
    try {
      const res = await fetch("/api/social-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: acc.id, isConnected: !acc.isConnected })
      });
      if (!res.ok) throw new Error("Failed");
      toast.success(`${acc.accountName} ${!acc.isConnected ? "connected" : "paused"}`);
      await loadSettings();
    } catch {
      toast.error("Could not update channel status");
    }
  }

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    setAddingAccount(true);
    try {
      const res = await fetch("/api/social-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: business?.id,
          platform: newPlatform,
          accountName: newAccountName,
          accountHandle: newAccountHandle,
          providerType: newProvider
        })
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not connect channel");
        return;
      }
      toast.success("Social channel added");
      setNewAccountName("");
      setNewAccountHandle("");
      await loadSettings();
    } catch {
      toast.error("Network error");
    } finally {
      setAddingAccount(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Workspace Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure your factual business profile (used to ground Gemini AI) and social publishing channels.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              Business Profile & AI Grounding
            </CardTitle>
            <CardDescription>
              Keep this accurate—AI copy generation relies strictly on this information.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveBusiness} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="bizName">Business Name</Label>
                  <Input id="bizName" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bizIndustry">Industry</Label>
                  <Input
                    id="bizIndustry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bizDesc">Business Description</Label>
                <Textarea
                  id="bizDesc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="bizAudience">Target Audience</Label>
                  <Input
                    id="bizAudience"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bizTone">Default Tone</Label>
                  <Input
                    id="bizTone"
                    value={defaultTone}
                    onChange={(e) => setDefaultTone(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bizWebsite">Website (Optional)</Label>
                <Input
                  id="bizWebsite"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://example.com"
                />
              </div>
              <Button type="submit" disabled={savingBiz}>
                {savingBiz ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Business Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-primary" />
              Social Channels
            </CardTitle>
            <CardDescription>
              Mock Provider simulates publishing safely; switch to Meta Adapter when Graph tokens are configured.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-3">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="font-medium text-sm truncate">{acc.accountName}</p>
                    <p className="text-xs text-muted-foreground">{acc.accountHandle}</p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      <PlatformBadge platform={acc.platform} />
                      <ProviderBadge provider={acc.providerType} />
                    </div>
                  </div>
                  <Switch
                    checked={acc.isConnected}
                    onCheckedChange={() => handleToggleAccount(acc)}
                    aria-label={`Toggle ${acc.accountName}`}
                  />
                </div>
              ))}
            </div>

            <form onSubmit={handleAddAccount} className="space-y-3 pt-4 border-t">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Connect Channel
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newPlatform}
                  onChange={(e) => setNewPlatform(e.target.value as "FACEBOOK" | "INSTAGRAM")}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="FACEBOOK">Facebook</option>
                  <option value="INSTAGRAM">Instagram</option>
                </select>
                <select
                  value={newProvider}
                  onChange={(e) => setNewProvider(e.target.value as "MOCK" | "META")}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="MOCK">Mock Provider</option>
                  <option value="META">Meta Adapter</option>
                </select>
              </div>
              <Input
                placeholder="Page or Account Name"
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                required
              />
              <Input
                placeholder="@handle"
                value={newAccountHandle}
                onChange={(e) => setNewAccountHandle(e.target.value)}
                required
              />
              <Button type="submit" variant="outline" className="w-full" disabled={addingAccount}>
                <Plus className="h-4 w-4" />
                Add Social Channel
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
