import { NextResponse } from "next/server";
import { getRecentLearningExamples } from "@/lib/ai/learner";
import { getDb, getSettings, type ProjectRecord } from "@/lib/db";
import { isProjectIgnored } from "@/lib/monitor/git-scanner";

export async function GET() {
  const db = getDb();
  const ignorePatterns = getSettings(db).ignoreProjects || [];
  const allProjects = db
    .prepare(`SELECT * FROM projects ORDER BY last_scanned_at DESC, id DESC`)
    .all() as ProjectRecord[];
  const projects = allProjects.filter(
    (p) => !isProjectIgnored(`${p.name} ${p.path}`, ignorePatterns)
  );
  const learning = getRecentLearningExamples(12, db);
  return NextResponse.json({ projects, learning });
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id: number;
      description?: string;
      audience_notes?: string;
      company_page_url?: string;
    };
    const db = getDb();
    const updated = db
      .prepare(
        `UPDATE projects
         SET description = COALESCE(?, description),
             audience_notes = COALESCE(?, audience_notes),
             company_page_url = COALESCE(?, company_page_url)
         WHERE id = ?
         RETURNING *`
      )
      .get(
        body.description ?? null,
        body.audience_notes ?? null,
        body.company_page_url ?? null,
        body.id
      ) as ProjectRecord | undefined;

    if (!updated) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    return NextResponse.json({ project: updated });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update project" },
      { status: 500 }
    );
  }
}
