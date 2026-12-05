import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type Database from "better-sqlite3";
import { getDb, getSettings, getTodayIsoDate, type WorkLogRecord } from "../db";

const execFileAsync = promisify(execFile);

export interface GitCommitSummary {
  hash: string;
  message: string;
  timestamp: string;
  filesChanged: string[];
}

export interface ScannedProjectWork {
  projectId: number;
  projectName: string;
  repoPath: string;
  commits: GitCommitSummary[];
  uncommittedFiles: string[];
  diffSummary: string;
}

function findGitRepos(baseDirs: string[], maxDepth = 2): string[] {
  const repos = new Set<string>();

  function walk(dir: string, depth: number) {
    if (depth > maxDepth || !fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    if (entries.some((e) => e.name === ".git" && e.isDirectory())) {
      repos.add(dir);
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "dist") {
        continue;
      }
      walk(path.join(dir, entry.name), depth + 1);
    }
  }

  for (const dir of baseDirs) {
    walk(dir, 0);
  }
  return Array.from(repos);
}

function extractProjectMeta(repoPath: string): {
  name: string;
  description: string;
  techStack: string[];
} {
  const name = path.basename(repoPath);
  let description = "";
  const techStack = new Set<string>();

  const pkgPath = path.join(repoPath, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
        name?: string;
        description?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      if (pkg.description) description = pkg.description;
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      for (const key of ["next", "react", "typescript", "playwright", "tailwindcss", "prisma", "express"]) {
        if (deps[key]) techStack.add(key);
      }
      if (techStack.size === 0) techStack.add("node");
    } catch {
      // ignore malformed package.json
    }
  }

  if (fs.existsSync(path.join(repoPath, "pyproject.toml"))) {
    techStack.add("python");
  }
  if (fs.existsSync(path.join(repoPath, "Cargo.toml"))) {
    techStack.add("rust");
  }
  if (fs.existsSync(path.join(repoPath, "go.mod"))) {
    techStack.add("go");
  }

  if (!description) {
    const readmePath = path.join(repoPath, "README.md");
    if (fs.existsSync(readmePath)) {
      try {
        const lines = fs
          .readFileSync(readmePath, "utf8")
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith("#") && !l.startsWith("!["));
        if (lines[0]) {
          description = lines[0].slice(0, 240);
        }
      } catch {
        // ignore
      }
    }
  }

  return { name, description, techStack: Array.from(techStack) };
}

async function runGit(repoPath: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", repoPath, ...args], {
      timeout: 5000,
    });
    return stdout.trim();
  } catch {
    return "";
  }
}

export function isProjectIgnored(nameOrPath: string, ignorePatterns: string[]): boolean {
  const lower = nameOrPath.toLowerCase();
  return ignorePatterns.some((pat) => {
    const p = pat.trim().toLowerCase();
    return p.length > 0 && lower.includes(p);
  });
}

export async function scanDailyGitWork(
  db: Database.Database = getDb(),
  customDirs?: string[]
): Promise<ScannedProjectWork[]> {
  const settings = getSettings(db);
  const dirs = customDirs ?? settings.scanDirs;
  const ignorePatterns = settings.ignoreProjects || [];
  const repoPaths = findGitRepos(dirs).filter((rp) => !isProjectIgnored(rp, ignorePatterns));
  const today = getTodayIsoDate();
  const results: ScannedProjectWork[] = [];

  const upsertProject = db.prepare(`
    INSERT INTO projects (name, path, description, tech_stack, last_scanned_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(path) DO UPDATE SET
      name = excluded.name,
      description = CASE WHEN projects.description = '' THEN excluded.description ELSE projects.description END,
      tech_stack = excluded.tech_stack,
      last_scanned_at = datetime('now')
    RETURNING id
  `);

  const upsertWorkLog = db.prepare(`
    INSERT INTO work_logs (project_id, date, commits_json, diff_summary)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(project_id, date) DO UPDATE SET
      commits_json = excluded.commits_json,
      diff_summary = excluded.diff_summary,
      created_at = datetime('now')
  `);

  for (const repoPath of repoPaths) {
    const meta = extractProjectMeta(repoPath);
    const projectRow = upsertProject.get(
      meta.name,
      repoPath,
      meta.description,
      JSON.stringify(meta.techStack)
    ) as { id: number };

    const logRaw = await runGit(repoPath, [
      "log",
      "--since=midnight",
      "--pretty=format:%h|%s|%cI",
      "--name-only",
    ]);

    const commits: GitCommitSummary[] = [];
    if (logRaw) {
      const blocks = logRaw.split(/\n(?=[0-9a-f]{7,}\|)/i);
      for (const block of blocks) {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        if (!lines[0]) continue;
        const [hash, message, timestamp] = lines[0].split("|");
        if (!hash || !message) continue;
        commits.push({
          hash,
          message,
          timestamp: timestamp || new Date().toISOString(),
          filesChanged: lines.slice(1),
        });
      }
    }

    const statusRaw = await runGit(repoPath, ["status", "-s"]);
    const uncommittedFiles = statusRaw
      ? statusRaw
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
      : [];

    if (commits.length === 0 && uncommittedFiles.length === 0) {
      continue;
    }

    const statRaw = await runGit(repoPath, ["diff", "--stat"]);
    const commitStatRaw =
      commits.length > 0
        ? await runGit(repoPath, ["log", "--since=midnight", "--stat", "--oneline"])
        : "";

    const diffSummary = [
      commitStatRaw ? `Commits today:\n${commitStatRaw}` : "",
      uncommittedFiles.length > 0
        ? `Uncommitted changes (${uncommittedFiles.length} files):\n${uncommittedFiles.slice(0, 15).join("\n")}`
        : "",
      statRaw ? `Working tree diff:\n${statRaw}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 2500);

    upsertWorkLog.run(projectRow.id, today, JSON.stringify(commits), diffSummary);

    results.push({
      projectId: projectRow.id,
      projectName: meta.name,
      repoPath,
      commits,
      uncommittedFiles,
      diffSummary,
    });
  }

  return results;
}

export function getTodayWorkLogs(db: Database.Database = getDb()): WorkLogRecord[] {
  const today = getTodayIsoDate();
  const ignorePatterns = getSettings(db).ignoreProjects || [];
  const rows = db
    .prepare(
      `SELECT w.*, p.name as project_name, p.path as project_path
       FROM work_logs w
       JOIN projects p ON p.id = w.project_id
       WHERE w.date = ?
       ORDER BY w.created_at DESC`
    )
    .all(today) as (WorkLogRecord & { project_path?: string })[];

  return rows.filter(
    (r) => !isProjectIgnored(`${r.project_name || ""} ${r.project_path || ""}`, ignorePatterns)
  );
}
