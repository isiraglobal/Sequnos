import { EventEmitter } from "node:events";
import { getDb, getSettings, getTodayBudgetUsage, type NicheRecord, type PostDraftRecord } from "../db";
import {
  networkInNiche,
  publishApprovedDraft,
  scanRepliesAndQueueDrafts,
  syncAccountKnowledge,
  warmFeedAndConnections,
  type ActionContext,
} from "./actions";
import { ensureLinkedInLoggedIn, getActiveLinkedInPage, humanDelay } from "./browser";

export interface SessionLogEvent {
  timestamp: string;
  message: string;
  level: "info" | "warn" | "error";
}

export interface SessionState {
  status: "idle" | "waiting_for_login" | "running" | "paused" | "stopping" | "error";
  sessionId: number | null;
  startedAt: string | null;
  endsAt: string | null;
  durationMinutes: number;
  logs: SessionLogEvent[];
}

class SequnosSessionRunner extends EventEmitter {
  private state: SessionState = {
    status: "idle",
    sessionId: null,
    startedAt: null,
    endsAt: null,
    durationMinutes: 10,
    logs: [],
  };

  private stopRequested = false;

  getState(): SessionState {
    return { ...this.state, logs: [...this.state.logs] };
  }

  private pushLog(message: string, level: SessionLogEvent["level"] = "info") {
    const event: SessionLogEvent = {
      timestamp: new Date().toISOString(),
      message,
      level,
    };
    this.state.logs = [...this.state.logs.slice(-149), event];
    this.emit("log", event);
    this.emit("state", this.getState());
  }

  async openBrowserOnly(): Promise<void> {
    this.pushLog("Opening headed Chromium browser for LinkedIn login/inspection...");
    const page = await getActiveLinkedInPage();
    await ensureLinkedInLoggedIn(page, (m) => this.pushLog(m));
  }

  async inspectDom(): Promise<unknown> {
    const page = await getActiveLinkedInPage();
    return page.evaluate(() => {
      const url = window.location.href;
      const title = document.title;
      const buttons = Array.from(document.querySelectorAll("button"))
        .slice(0, 40)
        .map((b) => ({
          text: (b.innerText || "").trim().slice(0, 40),
          aria: b.getAttribute("aria-label") || "",
        }))
        .filter((b) => b.text || b.aria);
      const dataUrns = document.querySelectorAll("[data-urn]").length;
      const dataIds = document.querySelectorAll("[data-id]").length;
      const articles = document.querySelectorAll('[role="article"], article').length;
      const h1 = document.querySelector("h1")?.textContent?.trim() || "";
      return { url, title, h1, dataUrns, dataIds, articles, buttons: buttons.slice(0, 20) };
    });
  }

  async startSession(durationMinutes?: number): Promise<SessionState> {
    if (this.state.status === "running" || this.state.status === "waiting_for_login") {
      return this.getState();
    }

    const db = getDb();
    const settings = getSettings(db);
    const minutes = durationMinutes ?? settings.dailySessionMinutes;
    const now = new Date();

    const row = db
      .prepare(`INSERT INTO session_runs (duration_seconds, status) VALUES (?, 'running') RETURNING id`)
      .get(minutes * 60) as { id: number };

    this.stopRequested = false;
    this.state = {
      status: "waiting_for_login",
      sessionId: row.id,
      startedAt: now.toISOString(),
      endsAt: null,
      durationMinutes: minutes,
      logs: [],
    };

    this.pushLog(`Opening headed Chromium browser (${minutes}-minute session will start once logged in)...`);

    // Run asynchronously so HTTP request returns immediately
    void this.runLoop(row.id, minutes);

    return this.getState();
  }

  stopSession(): SessionState {
    if (this.state.status === "running" || this.state.status === "waiting_for_login") {
      this.stopRequested = true;
      this.state.status = "stopping";
      this.pushLog("Stop requested — finishing current action safely...");
    }
    return this.getState();
  }

  private async runLoop(sessionId: number, durationMinutes: number): Promise<void> {
    const db = getDb();
    const settings = getSettings(db);
    const budget = getTodayBudgetUsage(db);

    try {
      const page = await getActiveLinkedInPage();
      const loggedIn = await ensureLinkedInLoggedIn(page, (m) => this.pushLog(m, "warn"));
      if (!loggedIn) {
        this.state.status = "waiting_for_login";
        this.emit("state", this.getState());
        const loginDeadline = Date.now() + 10 * 60_000; // wait up to 10 minutes for manual login/2FA
        let ready = false;
        while (Date.now() < loginDeadline && !this.stopRequested) {
          await humanDelay(2500, 3500);
          if (await ensureLinkedInLoggedIn(page, () => {})) {
            ready = true;
            break;
          }
        }
        if (!ready) {
          throw new Error(
            this.stopRequested
              ? "Session stopped before LinkedIn login completed."
              : "Timed out waiting for LinkedIn login (10 minutes)."
          );
        }
      }

      const started = new Date();
      const endTimeMs = started.getTime() + durationMinutes * 60_000;
      this.state.status = "running";
      this.state.startedAt = started.toISOString();
      this.state.endsAt = new Date(endTimeMs).toISOString();
      this.pushLog(`LinkedIn login confirmed! Running ${durationMinutes}-minute daily session...`);

      const shouldStop = () => this.stopRequested || Date.now() >= endTimeMs;

      const ctx: ActionContext = {
        page,
        db,
        sessionId,
        settings,
        budget,
        shouldStop,
        log: (m) => this.pushLog(m),
      };

      // Run paced passes until timer expires, Stop is clicked, or daily caps are reached
      for (let pass = 1; pass <= 3 && !shouldStop(); pass++) {
        if (pass === 1) {
          await syncAccountKnowledge(ctx);
        }
        // 1. Check if any approved post is waiting to be published today
        const approvedDrafts = db
          .prepare(`SELECT * FROM post_drafts WHERE status = 'approved' ORDER BY id ASC`)
          .all() as PostDraftRecord[];

        if (approvedDrafts.length > 0) {
          for (const draft of approvedDrafts) {
            if (shouldStop()) break;
            await publishApprovedDraft(ctx, draft);
          }
        } else if (pass === 1) {
          this.pushLog("No approved post for today — keeping LinkedIn warm & networking only.");
        }

        // 2. Warm up home feed & existing connections
        if (!shouldStop()) {
          await warmFeedAndConnections(ctx);
        }

        // 3. Network in enabled niches
        const niches = db
          .prepare(`SELECT * FROM niches WHERE enabled = 1 ORDER BY id ASC`)
          .all() as NicheRecord[];

        if (niches.length === 0 && pass === 1) {
          this.pushLog("No target niches configured yet — add niches in the Niches tab for targeted networking.", "warn");
        }

        for (const niche of niches) {
          if (shouldStop()) break;
          await networkInNiche(ctx, niche);
        }

        // 4. Scan unread messages and queue reply drafts
        if (!shouldStop()) {
          await scanRepliesAndQueueDrafts(ctx);
        }

        const capsReached =
          budget.like >= settings.maxLikesPerDay &&
          budget.comment >= settings.maxCommentsPerDay &&
          budget.connect >= settings.maxConnectsPerDay;

        if (capsReached) {
          this.pushLog("Daily safety caps reached — wrapping up session.");
          break;
        }

        if (!shouldStop() && pass < 3) {
          this.pushLog(`Pass ${pass} complete. Taking a brief human-like pause before next pass...`);
          await humanDelay(15_000, 25_000);
        }
      }

      const finalStatus = this.stopRequested ? "stopped" : "completed";
      db.prepare(
        `UPDATE session_runs
         SET ended_at = datetime('now'), actions_taken_json = ?, status = ?
         WHERE id = ?`
      ).run(JSON.stringify(budget), finalStatus, sessionId);

      this.state.status = "idle";
      this.pushLog(
        `Daily session ${finalStatus}. Today's totals — Likes: ${budget.like}, Comments: ${budget.comment}, Connects: ${budget.connect}, Posts: ${budget.post}.`
      );
    } catch (err) {
      const msg = (err as Error).message || "Unknown session error";
      db.prepare(
        `UPDATE session_runs SET ended_at = datetime('now'), status = 'error' WHERE id = ?`
      ).run(sessionId);
      this.state.status = "error";
      this.pushLog(`Session error: ${msg}`, "error");
    }
  }
}

const globalForRunner = globalThis as unknown as {
  __sequnosRunner?: SequnosSessionRunner;
};

export function getSessionRunner(): SequnosSessionRunner {
  if (!globalForRunner.__sequnosRunner) {
    globalForRunner.__sequnosRunner = new SequnosSessionRunner();
  }
  return globalForRunner.__sequnosRunner;
}
