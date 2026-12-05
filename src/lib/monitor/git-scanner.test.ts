import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getDb } from "../db";
import { getTodayWorkLogs, scanDailyGitWork } from "./git-scanner";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Local Git Work Monitor", () => {
  it("scans a git repository and records today's commits", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "sequnos-git-"));
    tempDirs.push(root);

    const repoDir = path.join(root, "demo-project");
    fs.mkdirSync(repoDir);
    fs.writeFileSync(
      path.join(repoDir, "package.json"),
      JSON.stringify({ name: "demo-project", description: "Demo builder project" })
    );

    execFileSync("git", ["init"], { cwd: repoDir });
    execFileSync("git", ["config", "user.email", "dev@example.com"], { cwd: repoDir });
    execFileSync("git", ["config", "user.name", "Dev"], { cwd: repoDir });
    execFileSync("git", ["add", "."], { cwd: repoDir });
    execFileSync("git", ["commit", "-m", "feat: add git scanner"], { cwd: repoDir });

    const db = getDb(path.join(root, "test.db"));
    const scanned = await scanDailyGitWork(db, [root]);

    expect(scanned.length).toBe(1);
    expect(scanned[0].projectName).toBe("demo-project");
    expect(scanned[0].commits[0].message).toBe("feat: add git scanner");

    const logs = getTodayWorkLogs(db);
    expect(logs.length).toBe(1);
    expect(logs[0].diff_summary).toContain("feat: add git scanner");
    db.close();
  });
});
