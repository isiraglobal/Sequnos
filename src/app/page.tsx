"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  ExternalLink,
  FolderGit2,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
} from "lucide-react";
import { OnboardingBanner } from "@/components/OnboardingBanner";

type PostAngle = "Ship Update" | "Technical Deep-Dive" | "Lesson Learned";

interface WorkLog {
  id: number;
  project_name: string;
  date: string;
  commits_json: string;
  diff_summary: string;
}

interface PostDraft {
  id: number;
  target_type: "personal" | "company";
  company_page_url: string;
  content: string;
  user_edited_content: string | null;
  status: "pending_approval" | "approved" | "posted" | "skipped";
  created_at: string;
}

interface Interaction {
  id: number;
  action_type: string;
  target_author: string;
  content: string;
  status: string;
  created_at: string;
}

interface SessionLogEvent {
  timestamp: string;
  message: string;
  level: "info" | "warn" | "error";
}

interface SessionState {
  status: "idle" | "waiting_for_login" | "running" | "paused" | "stopping" | "error";
  durationMinutes: number;
  endsAt: string | null;
  logs: SessionLogEvent[];
}

export default function CommandCenterPage() {
  const [session, setSession] = useState<SessionState>({
    status: "idle",
    durationMinutes: 10,
    endsAt: null,
    logs: [],
  });
  const [durationInput, setDurationInput] = useState(10);
  const [budget, setBudget] = useState<Record<string, number>>({});
  const [caps, setCaps] = useState<Record<string, number>>({});
  const [workLogs, setWorkLogs] = useState<WorkLog[]>([]);
  const [drafts, setDrafts] = useState<PostDraft[]>([]);
  const [draftEditor, setDraftEditor] = useState("");
  const [targetType, setTargetType] = useState<"personal" | "company">("personal");
  const [postAngle, setPostAngle] = useState<PostAngle>("Ship Update");
  const [companyUrl, setCompanyUrl] = useState("");
  const [companyPages, setCompanyPages] = useState<{ name: string; url: string }[]>([]);
  const [manualNote, setManualNote] = useState("");
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [sessRes, monRes, draftRes, intRes, setRes] = await Promise.all([
      fetch("/api/session"),
      fetch("/api/monitor/scan"),
      fetch("/api/drafts"),
      fetch("/api/interactions"),
      fetch("/api/settings"),
    ]);

    if (sessRes.ok) {
      const s = await sessRes.json();
      setSession(s.session);
      setBudget(s.budget || {});
      setCaps(s.caps || {});
    }
    if (monRes.ok) {
      const m = await monRes.json();
      setWorkLogs(m.logs || []);
    }
    if (draftRes.ok) {
      const d = await draftRes.json();
      const list = (d.drafts || []) as PostDraft[];
      setDrafts(list);
      const pending = list.find((x) => x.status === "pending_approval");
      if (pending) {
        setDraftEditor(pending.user_edited_content || pending.content);
      }
    }
    if (intRes.ok) {
      const i = await intRes.json();
      setInteractions(i.interactions || []);
    }
    if (setRes.ok) {
      const st = await setRes.json();
      setCompanyPages(st.settings?.companyPages || []);
      if (st.settings?.dailySessionMinutes) {
        setDurationInput(st.settings.dailySessionMinutes);
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const es = new EventSource("/api/session/stream");
    es.addEventListener("state", (e) => {
      try {
        setSession(JSON.parse((e as MessageEvent).data));
      } catch {
        // ignore
      }
    });
    es.addEventListener("log", (e) => {
      try {
        const log = JSON.parse((e as MessageEvent).data) as SessionLogEvent;
        setSession((prev) => ({
          ...prev,
          logs: [...prev.logs.slice(-149), log],
        }));
      } catch {
        // ignore
      }
    });
    return () => es.close();
  }, [loadAll]);

  const scanWork = async () => {
    setBusy("scan");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/monitor/scan", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setWorkLogs(data.logs || []);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const generateDraft = async () => {
    setBusy("draft");
    setErrorMsg(null);
    try {
      const selectedCompany = companyPages.find((c) => c.url === companyUrl);
      const anglePrefix = `Post angle: ${postAngle}.`;
      const combinedNote = manualNote.trim()
        ? `${anglePrefix}\n${manualNote.trim()}`
        : anglePrefix;
      const res = await fetch("/api/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          companyPageUrl: targetType === "company" ? companyUrl : "",
          companyName: selectedCompany?.name,
          manualNote: combinedNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setDraftEditor(data.draft.content);
      await loadAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleDraftDecision = async (id: number, action: "approve" | "skip") => {
    setBusy("decision");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/drafts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          action,
          editedContent: action === "approve" ? draftEditor : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await loadAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const triggerSession = async (action: "start" | "stop" | "open_browser") => {
    setBusy(action);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, durationMinutes: durationInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSession(data.session);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleReplyDecision = async (id: number, status: "approved" | "skipped") => {
    await fetch("/api/interactions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await loadAll();
  };

  const pendingDraft = drafts.find((d) => d.status === "pending_approval");
  const approvedDraft = drafts.find((d) => d.status === "approved");
  const pendingReplies = interactions.filter(
    (i) => i.action_type === "reply" && i.status === "pending_approval"
  );

  return (
    <div className="space-y-6">
      <OnboardingBanner onOpenBrowser={() => triggerSession("open_browser")} />

      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Top Row: Session Control + Daily Safety Budget */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold text-white">Daily Headed Session</h1>
              <p className="text-xs text-zinc-400">
                Runs a visible Chromium browser for a few minutes daily to warm up, network, and post approved updates.
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                session.status === "running"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : session.status === "waiting_for_login"
                  ? "bg-amber-500/20 text-amber-300"
                  : session.status === "error"
                  ? "bg-red-500/20 text-red-300"
                  : "bg-zinc-800 text-zinc-300"
              }`}
            >
              {session.status.replace(/_/g, " ").toUpperCase()}
            </span>
          </div>

          {session.status === "waiting_for_login" && (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Chromium is open — please sign in to LinkedIn in the browser window. Your{" "}
              {session.durationMinutes}-minute session will start automatically as soon as login completes.
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-zinc-300">
              <span>Minutes:</span>
              <input
                type="number"
                min={2}
                max={45}
                value={durationInput}
                onChange={(e) => setDurationInput(Number(e.target.value) || 10)}
                className="w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-white"
              />
            </label>

            {session.status !== "running" && session.status !== "waiting_for_login" ? (
              <button
                onClick={() => triggerSession("start")}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Start Daily Run
              </button>
            ) : (
              <button
                onClick={() => triggerSession("stop")}
                className="inline-flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-400"
              >
                <Square className="h-4 w-4" />
                Stop Safely
              </button>
            )}

            <button
              onClick={() => triggerSession("open_browser")}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3.5 py-2 text-sm text-zinc-200 hover:bg-zinc-800"
            >
              <ExternalLink className="h-4 w-4" />
              Open Browser (Login)
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-sm font-semibold text-zinc-200">Today&apos;s Safety Caps</h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {[
              ["Likes", budget.like || 0, caps.like || 15],
              ["Comments", budget.comment || 0, caps.comment || 4],
              ["Connects", budget.connect || 0, caps.connect || 5],
              ["Posts", budget.post || 0, 2],
            ].map(([label, used, max]) => (
              <div key={String(label)} className="flex items-center justify-between">
                <span className="text-zinc-400">{label}</span>
                <span className="font-mono text-zinc-200">
                  {used} / {max}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Middle Row: Today's Work Monitor & Ask-Before-Posting Gate */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">Today&apos;s Work Monitor</h2>
            </div>
            <button
              onClick={scanWork}
              disabled={busy === "scan"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === "scan" ? "animate-spin" : ""}`} />
              Scan Git Repos
            </button>
          </div>

          {workLogs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-xs text-zinc-400">
              No git commits or uncommitted changes scanned yet today. Click &quot;Scan Git Repos&quot; or add a quick note below.
            </p>
          ) : (
            <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {workLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                  <div className="text-xs font-semibold text-emerald-400">{log.project_name}</div>
                  <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] text-zinc-300">
                    {log.diff_summary.slice(0, 450)}
                  </pre>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 border-t border-zinc-800 pt-3">
            <textarea
              rows={2}
              placeholder="Optional note about what you shipped today..."
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-500"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as "personal" | "company")}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="personal">Personal Profile</option>
                <option value="company">Company Page</option>
              </select>

              <select
                aria-label="Post Angle"
                value={postAngle}
                onChange={(e) => setPostAngle(e.target.value as PostAngle)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="Ship Update">Ship Update</option>
                <option value="Technical Deep-Dive">Technical Deep-Dive</option>
                <option value="Lesson Learned">Lesson Learned</option>
              </select>

              {targetType === "company" && (
                <select
                  value={companyUrl}
                  onChange={(e) => setCompanyUrl(e.target.value)}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <option value="">Select Company Page...</option>
                  {companyPages.map((cp) => (
                    <option key={cp.url} value={cp.url}>
                      {cp.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                onClick={generateDraft}
                disabled={busy === "draft"}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {busy === "draft" ? "Drafting with NIM..." : "Draft Today's Post"}
              </button>
            </div>
          </div>
        </div>

        {/* Ask Before Posting Gate */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Should I post today?</h2>

          {pendingDraft ? (
            <div className="space-y-3">
              <div className="text-xs text-zinc-400">
                Target:{" "}
                <span className="font-medium text-zinc-200">
                  {pendingDraft.target_type === "company" ? "Company Page" : "Personal Feed"}
                </span>{" "}
                — edit freely; Sequnos learns from your edits.
              </div>
              <textarea
                rows={7}
                value={draftEditor}
                onChange={(e) => setDraftEditor(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleDraftDecision(pendingDraft.id, "approve")}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve for Next Run
                </button>
                <button
                  onClick={generateDraft}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                >
                  <RotateCcw className={`h-3.5 w-3.5 ${busy === "draft" ? "animate-spin" : ""}`} />
                  {busy === "draft" ? "Regenerating..." : "Regenerate"}
                </button>
                <button
                  onClick={() => handleDraftDecision(pendingDraft.id, "skip")}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Skip Posting (Warmup Only)
                </button>
              </div>
            </div>
          ) : approvedDraft ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200 space-y-2">
              <div className="font-semibold">Approved &amp; Queued for Headed Run</div>
              <p className="whitespace-pre-wrap text-zinc-200">
                {approvedDraft.user_edited_content || approvedDraft.content}
              </p>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-xs text-zinc-400">
              No pending post draft. Generate one from today&apos;s work on the left, or start a daily session to keep LinkedIn warm and network in your niches.
            </p>
          )}
        </div>
      </div>

      {/* Bottom Row: Live Browser Log + Pending Reply Approvals */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Live Headed Browser Log</h2>
          </div>
          <div className="mt-3 h-64 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs space-y-1.5">
            {session.logs.length === 0 ? (
              <div className="text-zinc-500">Waiting for session activity...</div>
            ) : (
              session.logs.map((l, idx) => (
                <div
                  key={idx}
                  className={
                    l.level === "error"
                      ? "text-red-400"
                      : l.level === "warn"
                      ? "text-amber-300"
                      : "text-zinc-300"
                  }
                >
                  <span className="text-zinc-500">[{l.timestamp.slice(11, 19)}]</span> {l.message}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">Pending Reply Drafts</h2>
          <div className="mt-3 h-64 overflow-y-auto space-y-2.5">
            {pendingReplies.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No pending DM or comment replies right now. Unread threads detected during a session appear here.
              </p>
            ) : (
              pendingReplies.map((r) => (
                <div key={r.id} className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">{r.target_author}</div>
                  <p className="whitespace-pre-wrap text-xs text-zinc-400">{r.content}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleReplyDecision(r.id, "approved")}
                      className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/30"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleReplyDecision(r.id, "skipped")}
                      className="rounded bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
