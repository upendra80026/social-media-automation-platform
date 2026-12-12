"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformBadge, PublishStatusBadge } from "@/components/posts/status-badges";

interface CalendarPost {
  id: string;
  title: string;
  platform: string;
  status: string;
  publishStatus: string;
  scheduledFor: string | null;
  publishedAt: string | null;
}

export default function ContentCalendarPage() {
  const [posts, setPosts] = useState<CalendarPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/posts", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPosts(data.posts || []);
    } catch {
      toast.error("Could not load content calendar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDayWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthLabel = currentMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric"
  });

  const cells: Array<{ day: number | null; items: CalendarPost[] }> = [];
  for (let i = 0; i < firstDayWeekday; i++) {
    cells.push({ day: null, items: [] });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const items = posts.filter((p) => {
      const targetDateStr = p.scheduledFor || p.publishedAt;
      if (!targetDateStr) return false;
      const d = new Date(targetDateStr);
      return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day;
    });
    cells.push({ day, items });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Content Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Visual schedule of approved, queued, and published social media posts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center font-semibold text-sm">{monthLabel}</span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const now = new Date();
              setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
          >
            Today
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-[520px] rounded-xl" />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-primary" />
              {monthLabel} Publishing Schedule
            </CardTitle>
            <CardDescription>Click any post entry to open it in the editor.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden border">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((wd) => (
                <div
                  key={wd}
                  className="bg-muted/60 px-2 py-2 text-center text-xs font-semibold text-muted-foreground"
                >
                  {wd}
                </div>
              ))}
              {cells.map((cell, idx) => (
                <div
                  key={idx}
                  className="min-h-[110px] bg-card p-2 flex flex-col gap-1.5 overflow-hidden"
                >
                  {cell.day !== null && (
                    <>
                      <span className="text-xs font-semibold text-muted-foreground">{cell.day}</span>
                      <div className="space-y-1">
                        {cell.items.map((item) => (
                          <Link
                            key={item.id}
                            href={`/editor/${item.id}`}
                            className="block rounded-md border bg-muted/40 p-1.5 text-[11px] hover:border-primary transition-colors"
                          >
                            <p className="font-medium truncate">{item.title}</p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <PlatformBadge platform={item.platform} />
                              <PublishStatusBadge status={item.publishStatus} />
                            </div>
                          </Link>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
