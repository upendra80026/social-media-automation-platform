"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformBadge, ProviderBadge } from "@/components/posts/status-badges";

interface SocialAccount {
  id: string;
  businessId: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  accountName: string;
  accountHandle: string;
  providerType: "MOCK" | "META";
  isConnected: boolean;
}

export default function SocialChannelsPage() {
  const [loading, setLoading] = useState(true);
  const [addingAccount, setAddingAccount] = useState(false);
  const [businessId, setBusinessId] = useState("");
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [newPlatform, setNewPlatform] = useState<"FACEBOOK" | "INSTAGRAM">("FACEBOOK");
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountHandle, setNewAccountHandle] = useState("");
  const [newProvider, setNewProvider] = useState<"MOCK" | "META">("MOCK");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const [bizRes, accRes] = await Promise.all([
        fetch("/api/businesses", { cache: "no-store" }),
        fetch("/api/social-accounts", { cache: "no-store" })
      ]);

      if (bizRes.ok) {
        const bizData = await bizRes.json();
        setBusinessId(bizData.businesses?.[0]?.id || "");
      }

      if (accRes.ok) {
        const accData = await accRes.json();
        setAccounts(accData.accounts || []);
      }
    } catch {
      toast.error("Failed to load social channels");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  async function handleToggleAccount(acc: SocialAccount) {
    try {
      const res = await fetch("/api/social-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: acc.id, isConnected: !acc.isConnected })
      });
      if (!res.ok) throw new Error("Failed");
      toast.success(`${acc.accountName} ${!acc.isConnected ? "connected" : "paused"}`);
      await loadAccounts();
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
          businessId,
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
      await loadAccounts();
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
        <h1 className="text-2xl font-bold tracking-tight">Social Channels</h1>
        <p className="text-sm text-muted-foreground">
          Manage your Facebook and Instagram publishing accounts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-primary" />
            Connected Accounts
          </CardTitle>
          <CardDescription>
            Mock Provider simulates publishing safely; switch to Meta Adapter when Graph tokens are configured.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            {accounts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No social channels connected yet.</p>
            ) : accounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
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
            <Button type="submit" variant="outline" className="w-full" disabled={addingAccount || !businessId}>
              {addingAccount ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Social Channel
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
