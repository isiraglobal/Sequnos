import { NextResponse } from "next/server";
import { getDb, type InteractionRecord, type NicheRecord } from "@/lib/db";

interface DailyBucket {
  date: string;
  like: number;
  comment: number;
  connect: number;
  reply: number;
  post: number;
  total: number;
}

interface SessionRunRow {
  id: number;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  actions_taken_json: string;
  status: string;
}

interface TopAuthorRow {
  target_author: string;
  count: number;
  last_action_at: string;
  action_types: string;
}

function getLast7DaysLocal(): string[] {
  const days: string[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    days.push(`${y}-${m}-${day}`);
  }
  return days;
}

export async function GET() {
  try {
    const db = getDb();

    // 1. All-time totals by action_type (completed or approved)
    const totalRows = db
      .prepare(
        `SELECT action_type, COUNT(*) as count
         FROM interactions
         WHERE status IN ('completed', 'approved')
         GROUP BY action_type`
      )
      .all() as { action_type: string; count: number }[];

    const totals: Record<string, number> = {
      like: 0,
      comment: 0,
      connect: 0,
      reply: 0,
      post: 0,
    };
    for (const row of totalRows) {
      totals[row.action_type] = row.count;
    }

    const sessionStats = db
      .prepare(
        `SELECT COUNT(*) as totalSessions, COALESCE(SUM(duration_seconds), 0) as totalSeconds
         FROM session_runs`
      )
      .get() as { totalSessions: number; totalSeconds: number };

    // 2. Last 7 days daily breakdown
    const last7Days = getLast7DaysLocal();
    const startDate = last7Days[0];
    const dailyRows = db
      .prepare(
        `SELECT date(created_at, 'localtime') as day, action_type, COUNT(*) as count
         FROM interactions
         WHERE date(created_at, 'localtime') >= ?
           AND status IN ('completed', 'approved')
         GROUP BY day, action_type`
      )
      .all(startDate) as { day: string; action_type: string; count: number }[];

    const bucketMap = new Map<string, DailyBucket>();
    for (const day of last7Days) {
      bucketMap.set(day, {
        date: day,
        like: 0,
        comment: 0,
        connect: 0,
        reply: 0,
        post: 0,
        total: 0,
      });
    }

    for (const row of dailyRows) {
      const bucket = bucketMap.get(row.day);
      if (!bucket) continue;
      if (
        row.action_type === "like" ||
        row.action_type === "comment" ||
        row.action_type === "connect" ||
        row.action_type === "reply" ||
        row.action_type === "post"
      ) {
        bucket[row.action_type] += row.count;
        bucket.total += row.count;
      }
    }

    const daily = Array.from(bucketMap.values());

    // 3. Recent session run history
    const rawSessions = db
      .prepare(
        `SELECT id, started_at, ended_at, duration_seconds, actions_taken_json, status
         FROM session_runs
         ORDER BY id DESC
         LIMIT 20`
      )
      .all() as SessionRunRow[];

    const sessions = rawSessions.map((s) => {
      let actionsTaken: Record<string, number> = {};
      try {
        actionsTaken = JSON.parse(s.actions_taken_json || "{}");
      } catch {
        actionsTaken = {};
      }
      return {
        id: s.id,
        started_at: s.started_at,
        ended_at: s.ended_at,
        duration_seconds: s.duration_seconds,
        actions_taken: actionsTaken,
        status: s.status,
      };
    });

    // 4. Top engaged authors
    const topAuthors = db
      .prepare(
        `SELECT target_author,
                COUNT(*) as count,
                MAX(created_at) as last_action_at,
                GROUP_CONCAT(DISTINCT action_type) as action_types
         FROM interactions
         WHERE target_author != ''
           AND status IN ('completed', 'approved')
         GROUP BY target_author
         ORDER BY count DESC, last_action_at DESC
         LIMIT 10`
      )
      .all() as TopAuthorRow[];

    // 5. Niches summary
    const niches = db
      .prepare(`SELECT id, name, keywords_json, enabled, created_at FROM niches ORDER BY enabled DESC, id DESC`)
      .all() as NicheRecord[];

    const parsedNiches = niches.map((n) => {
      let keywords: string[] = [];
      try {
        keywords = JSON.parse(n.keywords_json || "[]");
      } catch {
        keywords = [];
      }
      return {
        id: n.id,
        name: n.name,
        keywords,
        enabled: Boolean(n.enabled),
      };
    });

    // 6. Recent interactions for CSV export
    const interactions = db
      .prepare(`SELECT * FROM interactions ORDER BY id DESC LIMIT 500`)
      .all() as InteractionRecord[];

    return NextResponse.json({
      totals: {
        ...totals,
        sessions: sessionStats.totalSessions,
        totalMinutes: Math.round(sessionStats.totalSeconds / 60),
      },
      daily,
      sessions,
      topAuthors: topAuthors.map((a) => ({
        author: a.target_author,
        count: a.count,
        lastActionAt: a.last_action_at,
        actionTypes: a.action_types ? a.action_types.split(",") : [],
      })),
      niches: parsedNiches,
      interactions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load analytics" },
      { status: 500 }
    );
  }
}
