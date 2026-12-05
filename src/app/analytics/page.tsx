"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Download,
  FileText,
  Heart,
  MessageSquare,
  RefreshCw,
  UserPlus,
  Users,
} from "lucide-react";

interface DailyBucket {
  date: string;
  like: number;
  comment: number;
  connect: number;
  reply: number;
  post: number;
  total: number;
}

interface SessionRun {
  id: number;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  actions_taken: Record<string, number>;
  status: string;
}

interface TopAuthor {
  author: string;
  count: number;
  lastActionAt: string;
  actionTypes: string[];
}

interface NicheSummary {
  id: number;
  name: string;
  keywords: string[];
  enabled: boolean;
}

interface InteractionRow {
  id: number;
  session_id: number | null;
  action_type: string;
  target_url: string;
  target_author: string;
  content: string;
  status: string;
  created_at: string;
}

interface AnalyticsData {
  totals: {
    like: number;
    comment: number;
    connect: number;
    reply: number;
    post: number;
    sessions: number;
    totalMinutes: number;
  };
  daily: DailyBucket[];
  sessions: SessionRun[];
  topAuthors: TopAuthor[];
  niches: NicheSummary[];
  interactions: InteractionRow[];
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0s";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/analytics");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load analytics");
      setData(json as AnalyticsData);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const downloadCsv = () => {
    if (!data) return;
    const headers = [
      "id",
      "session_id",
      "created_at",
      "action_type",
      "status",
      "target_author",
      "target_url",
      "content",
    ];
    const rows = data.interactions.map((row) =>
      [
        escapeCsvCell(row.id),
        escapeCsvCell(row.session_id),
        escapeCsvCell(row.created_at),
        escapeCsvCell(row.action_type),
        escapeCsvCell(row.status),
        escapeCsvCell(row.target_author),
        escapeCsvCell(row.target_url),
        escapeCsvCell(row.content),
      ].join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `sequnos-interactions-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxDailyTotal = Math.max(
    1,
    ...(data?.daily.map((d) => d.total) ?? [1])
  );

  const kpis = [
    {
      label: "Likes",
      value: data?.totals.like ?? 0,
      icon: Heart,
      accent: "text-rose-400",
    },
    {
      label: "Comments",
      value: data?.totals.comment ?? 0,
      icon: MessageSquare,
      accent: "text-sky-400",
    },
    {
      label: "Connections",
      value: data?.totals.connect ?? 0,
      icon: UserPlus,
      accent: "text-indigo-400",
    },
    {
      label: "Posts",
      value: data?.totals.post ?? 0,
      icon: FileText,
      accent: "text-amber-400",
    },
    {
      label: "Sessions",
      value: data?.totals.sessions ?? 0,
      sub: `${data?.totals.totalMinutes ?? 0}m total`,
      icon: Activity,
      accent: "text-emerald-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Analytics &amp; Activity</h1>
          <p className="text-xs text-zinc-400">
            7-day LinkedIn engagement breakdown, session run history, and interaction exports.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={downloadCsv}
            disabled={!data || data.interactions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {errorMsg}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.accent}`} />
              </div>
              <div className="mt-2 text-2xl font-semibold tracking-tight text-white">
                {loading && !data ? "—" : kpi.value}
              </div>
              {kpi.sub && (
                <div className="mt-0.5 text-[11px] text-zinc-500">{kpi.sub}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* 7-Day Activity Breakdown */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">7-Day Activity Breakdown</h2>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-400" /> Likes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" /> Comments
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-indigo-400" /> Connections
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Replies
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Posts
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {(data?.daily ?? []).map((day) => {
            const pct = (val: number) => `${Math.round((val / maxDailyTotal) * 100)}%`;
            return (
              <div key={day.date} className="grid grid-cols-12 items-center gap-3 text-xs">
                <div className="col-span-3 font-mono text-zinc-400 sm:col-span-2">
                  {day.date}
                </div>
                <div className="col-span-7 sm:col-span-8">
                  <div className="flex h-5 w-full overflow-hidden rounded-md bg-zinc-950 ring-1 ring-zinc-800">
                    {day.like > 0 && (
                      <div
                        style={{ width: pct(day.like) }}
                        className="bg-rose-400/85"
                        title={`Likes: ${day.like}`}
                      />
                    )}
                    {day.comment > 0 && (
                      <div
                        style={{ width: pct(day.comment) }}
                        className="bg-sky-400/85"
                        title={`Comments: ${day.comment}`}
                      />
                    )}
                    {day.connect > 0 && (
                      <div
                        style={{ width: pct(day.connect) }}
                        className="bg-indigo-400/85"
                        title={`Connections: ${day.connect}`}
                      />
                    )}
                    {day.reply > 0 && (
                      <div
                        style={{ width: pct(day.reply) }}
                        className="bg-emerald-400/85"
                        title={`Replies: ${day.reply}`}
                      />
                    )}
                    {day.post > 0 && (
                      <div
                        style={{ width: pct(day.post) }}
                        className="bg-amber-400/85"
                        title={`Posts: ${day.post}`}
                      />
                    )}
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono text-zinc-300">
                  {day.total}
                </div>
              </div>
            );
          })}
          {!loading && (!data || data.daily.length === 0) && (
            <p className="text-xs text-zinc-500">No activity recorded in the last 7 days.</p>
          )}
        </div>
      </div>

      {/* Top Engaged Authors & Niches */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Top Engaged Authors</h2>
          </div>
          <div className="mt-3 space-y-2">
            {(data?.topAuthors ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">
                No author interactions logged yet. Run a daily session to populate this list.
              </p>
            ) : (
              data?.topAuthors.map((author) => (
                <div
                  key={author.author}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-zinc-200">{author.author}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {author.actionTypes.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-emerald-400">
                    {author.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">Configured Niches</h2>
          <div className="mt-3 space-y-2">
            {(data?.niches ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">
                No niches configured yet. Add niches in the Niches tab to target specific communities.
              </p>
            ) : (
              data?.niches.map((niche) => (
                <div
                  key={niche.id}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-200">{niche.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        niche.enabled
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {niche.enabled ? "Active" : "Paused"}
                    </span>
                  </div>
                  {niche.keywords.length > 0 && (
                    <div className="mt-1 text-[11px] text-zinc-400">
                      {niche.keywords.join(" · ")}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Session Runs Table */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
        <h2 className="text-base font-semibold text-white">Recent Session Runs</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-2 pr-4 font-medium">Run</th>
                <th className="py-2 pr-4 font-medium">Started</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Duration</th>
                <th className="py-2 font-medium">Actions Taken</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {(data?.sessions ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-zinc-500">
                    No session runs recorded yet.
                  </td>
                </tr>
              ) : (
                data?.sessions.map((s) => {
                  const actionEntries = Object.entries(s.actions_taken || {}).filter(
                    ([, v]) => v > 0
                  );
                  return (
                    <tr key={s.id} className="text-zinc-300">
                      <td className="py-2.5 pr-4 font-mono text-zinc-400">#{s.id}</td>
                      <td className="py-2.5 pr-4 font-mono text-zinc-300">
                        {s.started_at}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            s.status === "completed"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : s.status === "running"
                              ? "bg-sky-500/15 text-sky-300"
                              : s.status === "error"
                              ? "bg-red-500/15 text-red-300"
                              : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono">
                        {formatDuration(s.duration_seconds)}
                      </td>
                      <td className="py-2.5">
                        {actionEntries.length === 0 ? (
                          <span className="text-zinc-500">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {actionEntries.map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300"
                              >
                                {k}: {v}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
