import { NextResponse } from "next/server";
import { formatKnowledgeContext, formatLearningGuidance, recordFeedback } from "@/lib/ai/learner";
import { generateWithNim } from "@/lib/ai/nim-client";
import { buildDailyPostMessages } from "@/lib/ai/prompts";
import { getDb, getSettings, type PostDraftRecord, type ProjectRecord } from "@/lib/db";
import { getTodayWorkLogs, isProjectIgnored } from "@/lib/monitor/git-scanner";

export async function GET() {
  const db = getDb();
  const drafts = db
    .prepare(`SELECT * FROM post_drafts ORDER BY id DESC LIMIT 20`)
    .all() as PostDraftRecord[];
  return NextResponse.json({ drafts });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      targetType?: "personal" | "company";
      companyPageUrl?: string;
      companyName?: string;
      manualNote?: string;
    };

    const db = getDb();
    const settings = getSettings(db);
    const workLogs = getTodayWorkLogs(db);
    const projects = (db.prepare(`SELECT * FROM projects`).all() as ProjectRecord[]).filter(
      (p) => !isProjectIgnored(`${p.name} ${p.path}`, settings.ignoreProjects || [])
    );

    const workSummaryParts = workLogs.slice(0, 4).map(
      (w) => `Project: ${w.project_name || "Unknown"}\n${w.diff_summary.slice(0, 500)}`
    );
    if (body.manualNote?.trim()) {
      workSummaryParts.push(`Manual user note:\n${body.manualNote.trim()}`);
    }

    const workSummary =
      workSummaryParts.join("\n\n---\n\n") ||
      "No new git commits detected today; share a concise reflection on ongoing engineering work.";

    const projectsContext = projects
      .map((p) => `- ${p.name}: ${p.description || "No description"} (Stack: ${p.tech_stack})`)
      .join("\n");

    const targetType = body.targetType === "company" ? "company" : "personal";
    const learningGuidance = formatLearningGuidance(db);
    const knowledgeContext = formatKnowledgeContext(db);

    const content = await generateWithNim(
      buildDailyPostMessages({
        workSummary,
        projectsContext,
        learningGuidance,
        knowledgeContext,
        voiceTone: settings.voiceTone,
        targetType,
        companyName: body.companyName,
      })
    );

    const inserted = db
      .prepare(
        `INSERT INTO post_drafts (target_type, company_page_url, content, source_work_summary, status)
         VALUES (?, ?, ?, ?, 'pending_approval')
         RETURNING *`
      )
      .get(
        targetType,
        body.companyPageUrl || "",
        content,
        workSummary.slice(0, 1000)
      ) as PostDraftRecord;

    return NextResponse.json({ draft: inserted });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to generate draft" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id: number;
      action: "approve" | "skip";
      editedContent?: string;
    };

    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM post_drafts WHERE id = ?`)
      .get(body.id) as PostDraftRecord | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    }

    if (body.action === "skip") {
      const updated = db
        .prepare(
          `UPDATE post_drafts SET status = 'skipped', updated_at = datetime('now') WHERE id = ? RETURNING *`
        )
        .get(body.id) as PostDraftRecord;

      recordFeedback(
        {
          feedbackType: "skipped",
          originalDraft: existing.content,
          contextTags: existing.target_type,
        },
        db
      );
      return NextResponse.json({ draft: updated });
    }

    const finalText = body.editedContent?.trim() || existing.content;
    const wasEdited = finalText !== existing.content.trim();

    const updated = db
      .prepare(
        `UPDATE post_drafts
         SET status = 'approved',
             user_edited_content = ?,
             updated_at = datetime('now')
         WHERE id = ?
         RETURNING *`
      )
      .get(wasEdited ? finalText : null, body.id) as PostDraftRecord;

    recordFeedback(
      {
        feedbackType: wasEdited ? "edited" : "approved",
        originalDraft: existing.content,
        finalDraft: finalText,
        contextTags: existing.target_type,
      },
      db
    );

    return NextResponse.json({ draft: updated });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update draft" },
      { status: 500 }
    );
  }
}
