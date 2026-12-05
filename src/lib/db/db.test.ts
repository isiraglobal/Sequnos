import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatLearningGuidance, recordFeedback } from "../ai/learner";
import { getDb, getSettings, getTodayBudgetUsage, updateSettings } from "./index";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("SQLite DB & Learning Memory", () => {
  it("initializes schema, updates settings, and tracks budget", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sequnos-db-"));
    tempDirs.push(dir);
    const db = getDb(path.join(dir, "test.db"));

    const updated = updateSettings({ dailySessionMinutes: 15, maxLikesPerDay: 20 }, db);
    expect(updated.dailySessionMinutes).toBe(15);
    expect(updated.maxLikesPerDay).toBe(20);
    expect(getSettings(db).dailySessionMinutes).toBe(15);

    db.prepare(
      `INSERT INTO interactions (action_type, target_url, target_author, content, status)
       VALUES ('like', 'https://linkedin.com', 'Alice', 'Nice', 'completed')`
    ).run();

    const budget = getTodayBudgetUsage(db);
    expect(budget.like).toBe(1);
    expect(budget.comment).toBe(0);

    recordFeedback(
      {
        feedbackType: "edited",
        originalDraft: "Excited to announce!",
        finalDraft: "Shipped local git scanning today.",
        contextTags: "personal",
      },
      db
    );

    const guidance = formatLearningGuidance(db);
    expect(guidance).toContain("Shipped local git scanning today.");
    db.close();
  });
});
