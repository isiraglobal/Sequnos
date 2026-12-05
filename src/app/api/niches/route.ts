import { NextResponse } from "next/server";
import { getDb, type NicheRecord } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const niches = db.prepare(`SELECT * FROM niches ORDER BY id DESC`).all() as NicheRecord[];
  return NextResponse.json({ niches });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name: string;
      keywords: string[];
      personaNotes?: string;
    };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Niche name is required" }, { status: 400 });
    }
    const db = getDb();
    const niche = db
      .prepare(
        `INSERT INTO niches (name, keywords_json, persona_notes, enabled)
         VALUES (?, ?, ?, 1)
         RETURNING *`
      )
      .get(
        body.name.trim(),
        JSON.stringify(body.keywords ?? []),
        body.personaNotes?.trim() || ""
      ) as NicheRecord;

    return NextResponse.json({ niche });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create niche" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { id: number; enabled: boolean };
    const db = getDb();
    const niche = db
      .prepare(`UPDATE niches SET enabled = ? WHERE id = ? RETURNING *`)
      .get(body.enabled ? 1 : 0, body.id) as NicheRecord | undefined;

    if (!niche) {
      return NextResponse.json({ error: "Niche not found" }, { status: 404 });
    }
    return NextResponse.json({ niche });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update niche" },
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
  const db = getDb();
  db.prepare(`DELETE FROM niches WHERE id = ?`).run(id);
  return NextResponse.json({ deleted: true });
}
