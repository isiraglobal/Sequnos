import type Database from "better-sqlite3";
import { getDb, type KnowledgeRecord, type LearningExampleRecord } from "../db";

export type FeedbackType = LearningExampleRecord["feedback_type"];

export function upsertKnowledge(
  input: {
    category: KnowledgeRecord["category"];
    title: string;
    content: string;
    source?: KnowledgeRecord["source"];
  },
  db: Database.Database = getDb()
): KnowledgeRecord {
  return db
    .prepare(
      `INSERT INTO account_knowledge (category, title, content, source, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(category, title) DO UPDATE SET
         content = excluded.content,
         source = excluded.source,
         updated_at = datetime('now')
       RETURNING *`
    )
    .get(input.category, input.title, input.content, input.source ?? "user") as KnowledgeRecord;
}

export function listKnowledge(db: Database.Database = getDb()): KnowledgeRecord[] {
  return db
    .prepare(`SELECT * FROM account_knowledge ORDER BY category ASC, updated_at DESC`)
    .all() as KnowledgeRecord[];
}

export function formatKnowledgeContext(db: Database.Database = getDb()): string {
  const items = listKnowledge(db);
  if (items.length === 0) {
    return "";
  }
  const lines = ["### Account Knowledge Base (Always stay relevant to this)"];
  for (const item of items.slice(0, 20)) {
    lines.push(`- [${item.category}] ${item.title}: ${item.content}`);
  }
  return lines.join("\n");
}

export function recordFeedback(
  input: {
    feedbackType: FeedbackType;
    originalDraft: string;
    finalDraft?: string;
    contextTags?: string;
  },
  db: Database.Database = getDb()
): void {
  db.prepare(
    `INSERT INTO learning_examples (feedback_type, original_draft, final_draft, context_tags)
     VALUES (?, ?, ?, ?)`
  ).run(
    input.feedbackType,
    input.originalDraft,
    input.finalDraft ?? "",
    input.contextTags ?? ""
  );
}

export function getRecentLearningExamples(
  limit = 6,
  db: Database.Database = getDb()
): LearningExampleRecord[] {
  return db
    .prepare(
      `SELECT * FROM learning_examples
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as LearningExampleRecord[];
}

export function formatLearningGuidance(db: Database.Database = getDb()): string {
  const examples = getRecentLearningExamples(6, db);
  if (examples.length === 0) {
    return "No prior user edits recorded yet. Keep the tone grounded, specific, and human.";
  }

  const lines: string[] = ["Recent user feedback & style adaptations (follow these closely):"];
  for (const ex of examples) {
    if (ex.feedback_type === "edited" || ex.feedback_type === "reply_edited") {
      lines.push(
        `- User edited a draft (${ex.context_tags || "general"}):\n  Original: ${ex.original_draft.slice(0, 180)}\n  Preferred: ${ex.final_draft.slice(0, 220)}`
      );
    } else if (ex.feedback_type === "skipped") {
      lines.push(
        `- User skipped/rejected this style/topic (${ex.context_tags || "general"}): ${ex.original_draft.slice(0, 160)}`
      );
    } else if (ex.feedback_type === "approved") {
      lines.push(
        `- User approved as-is (${ex.context_tags || "general"}): ${ex.original_draft.slice(0, 160)}`
      );
    }
  }
  return lines.join("\n");
}
