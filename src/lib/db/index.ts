import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { getDbPath, getDefaultNimModel, getDefaultScanDirs } from "../config";
import { initializeSchema } from "./schema";

export interface AppSettings {
  dailySessionMinutes: number;
  maxLikesPerDay: number;
  maxCommentsPerDay: number;
  maxConnectsPerDay: number;
  maxRepliesPerDay: number;
  scanDirs: string[];
  ignoreProjects: string[];
  nimModel: string;
  companyPages: { name: string; url: string }[];
  autoReplyEnabled: boolean;
  voiceTone: string;
}

export interface ProjectRecord {
  id: number;
  name: string;
  path: string;
  description: string;
  tech_stack: string;
  audience_notes: string;
  company_page_url: string;
  last_scanned_at: string | null;
}

export interface WorkLogRecord {
  id: number;
  project_id: number;
  project_name?: string;
  date: string;
  commits_json: string;
  diff_summary: string;
  created_at: string;
}

export interface PostDraftRecord {
  id: number;
  target_type: "personal" | "company";
  company_page_url: string;
  content: string;
  user_edited_content: string | null;
  source_work_summary: string;
  status: "pending_approval" | "approved" | "posted" | "skipped";
  created_at: string;
  updated_at: string;
}

export interface NicheRecord {
  id: number;
  name: string;
  keywords_json: string;
  persona_notes: string;
  enabled: number;
  created_at: string;
}

export interface InteractionRecord {
  id: number;
  session_id: number | null;
  action_type: "like" | "comment" | "connect" | "reply" | "post";
  target_url: string;
  target_author: string;
  content: string;
  status: "pending_approval" | "approved" | "completed" | "skipped" | "failed";
  created_at: string;
}

export interface LearningExampleRecord {
  id: number;
  feedback_type: "edited" | "approved" | "skipped" | "reply_edited";
  original_draft: string;
  final_draft: string;
  context_tags: string;
  created_at: string;
}

export interface KnowledgeRecord {
  id: number;
  category: "profile" | "goal" | "company" | "topic_history" | "network_note" | "rule";
  title: string;
  content: string;
  source: "auto_scraped" | "user" | "ai_learned";
  updated_at: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  dailySessionMinutes: 10,
  maxLikesPerDay: 15,
  maxCommentsPerDay: 4,
  maxConnectsPerDay: 5,
  maxRepliesPerDay: 6,
  scanDirs: getDefaultScanDirs(),
  ignoreProjects: [],
  nimModel: getDefaultNimModel(),
  companyPages: [],
  autoReplyEnabled: false,
  voiceTone: "Authentic builder, concise, technical yet accessible, zero hype or AI buzzwords.",
};

const globalForDb = globalThis as unknown as {
  __sequnosDb?: Database.Database;
  __sequnosDbPath?: string;
};

export function getDb(customPath?: string): Database.Database {
  const targetPath = customPath || getDbPath();
  if (globalForDb.__sequnosDb && globalForDb.__sequnosDbPath === targetPath) {
    return globalForDb.__sequnosDb;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const db = new Database(targetPath);
  initializeSchema(db);

  if (!customPath) {
    globalForDb.__sequnosDb = db;
    globalForDb.__sequnosDbPath = targetPath;
  }
  return db;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getSettings(db: Database.Database = getDb()): AppSettings {
  const rows = db.prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const parseJson = <T>(key: string, fallback: T): T => {
    const raw = map.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  return {
    dailySessionMinutes: parseJson("dailySessionMinutes", DEFAULT_SETTINGS.dailySessionMinutes),
    maxLikesPerDay: parseJson("maxLikesPerDay", DEFAULT_SETTINGS.maxLikesPerDay),
    maxCommentsPerDay: parseJson("maxCommentsPerDay", DEFAULT_SETTINGS.maxCommentsPerDay),
    maxConnectsPerDay: parseJson("maxConnectsPerDay", DEFAULT_SETTINGS.maxConnectsPerDay),
    maxRepliesPerDay: parseJson("maxRepliesPerDay", DEFAULT_SETTINGS.maxRepliesPerDay),
    scanDirs: parseJson("scanDirs", getDefaultScanDirs()),
    ignoreProjects: parseJson("ignoreProjects", DEFAULT_SETTINGS.ignoreProjects),
    nimModel: parseJson("nimModel", getDefaultNimModel()),
    companyPages: parseJson("companyPages", DEFAULT_SETTINGS.companyPages),
    autoReplyEnabled: parseJson("autoReplyEnabled", DEFAULT_SETTINGS.autoReplyEnabled),
    voiceTone: parseJson("voiceTone", DEFAULT_SETTINGS.voiceTone),
  };
}

export function updateSettings(partial: Partial<AppSettings>, db: Database.Database = getDb()): AppSettings {
  const stmt = db.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  const tx = db.transaction((entries: [string, unknown][]) => {
    for (const [k, v] of entries) {
      if (v !== undefined) {
        stmt.run(k, JSON.stringify(v));
      }
    }
  });
  tx(Object.entries(partial));
  return getSettings(db);
}

export function getTodayBudgetUsage(db: Database.Database = getDb()): Record<string, number> {
  const today = getTodayIsoDate();
  const rows = db
    .prepare(
      `SELECT action_type, COUNT(*) as count
       FROM interactions
       WHERE date(created_at, 'localtime') = ? AND status IN ('completed', 'approved')
       GROUP BY action_type`
    )
    .all(today) as { action_type: string; count: number }[];

  const counts: Record<string, number> = { like: 0, comment: 0, connect: 0, reply: 0, post: 0 };
  for (const row of rows) {
    counts[row.action_type] = row.count;
  }
  return counts;
}
