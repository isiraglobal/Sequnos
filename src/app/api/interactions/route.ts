import { NextResponse } from "next/server";
import { recordFeedback } from "@/lib/ai/learner";
import { getDb, type InteractionRecord } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const interactions = db
    .prepare(`SELECT * FROM interactions ORDER BY id DESC LIMIT 40`)
    .all() as InteractionRecord[];
  return NextResponse.json({ interactions });
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id: number;
      status: "approved" | "skipped";
      editedReply?: string;
    };
    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM interactions WHERE id = ?`)
      .get(body.id) as InteractionRecord | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Interaction not found" }, { status: 404 });
    }

    const updatedContent = body.editedReply?.trim()
      ? `${existing.content.split("\nSuggested Reply:")[0]}\nApproved Reply: ${body.editedReply.trim()}`
      : existing.content;

    const updated = db
      .prepare(`UPDATE interactions SET status = ?, content = ? WHERE id = ? RETURNING *`)
      .get(body.status, updatedContent, body.id) as InteractionRecord;

    if (body.editedReply?.trim()) {
      recordFeedback(
        {
          feedbackType: "reply_edited",
          originalDraft: existing.content,
          finalDraft: body.editedReply.trim(),
          contextTags: `reply:${existing.target_author}`,
        },
        db
      );
    }

    return NextResponse.json({ interaction: updated });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update interaction" },
      { status: 500 }
    );
  }
}
