import { NextResponse } from "next/server";
import { listKnowledge, upsertKnowledge } from "@/lib/ai/learner";
import { getDb, type KnowledgeRecord } from "@/lib/db";

export async function GET() {
  const items = listKnowledge(getDb());
  return NextResponse.json({ knowledge: items });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      category: KnowledgeRecord["category"];
      title: string;
      content: string;
    };
    if (!body.title?.trim() || !body.content?.trim()) {
      return NextResponse.json({ error: "Title and content are required" }, { status: 400 });
    }
    const item = upsertKnowledge({
      category: body.category || "goal",
      title: body.title.trim(),
      content: body.content.trim(),
      source: "user",
    });
    return NextResponse.json({ item });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to save knowledge item" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  getDb().prepare(`DELETE FROM account_knowledge WHERE id = ?`).run(id);
  return NextResponse.json({ deleted: true });
}
