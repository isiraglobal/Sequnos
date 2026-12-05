import { NextResponse } from "next/server";
import { getDb, getSettings, getTodayBudgetUsage } from "@/lib/db";
import { getSessionRunner } from "@/lib/linkedin/session-runner";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const runner = getSessionRunner();
  if (searchParams.get("debug") === "dom") {
    const dom = await runner.inspectDom();
    return NextResponse.json({ dom });
  }
  const db = getDb();
  const settings = getSettings(db);
  const budget = getTodayBudgetUsage(db);
  return NextResponse.json({
    session: runner.getState(),
    budget,
    caps: {
      like: settings.maxLikesPerDay,
      comment: settings.maxCommentsPerDay,
      connect: settings.maxConnectsPerDay,
      reply: settings.maxRepliesPerDay,
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action: "start" | "stop" | "open_browser";
      durationMinutes?: number;
    };
    const runner = getSessionRunner();

    if (body.action === "open_browser") {
      await runner.openBrowserOnly();
      return NextResponse.json({ session: runner.getState() });
    }
    if (body.action === "stop") {
      return NextResponse.json({ session: runner.stopSession() });
    }
    if (body.action === "start") {
      const state = await runner.startSession(body.durationMinutes);
      return NextResponse.json({ session: state });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Session action failed" },
      { status: 500 }
    );
  }
}
