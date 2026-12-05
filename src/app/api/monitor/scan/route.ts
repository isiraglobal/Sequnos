import { NextResponse } from "next/server";
import { getTodayWorkLogs, scanDailyGitWork } from "@/lib/monitor/git-scanner";

export async function GET() {
  const logs = getTodayWorkLogs();
  return NextResponse.json({ logs });
}

export async function POST() {
  try {
    const scanned = await scanDailyGitWork();
    const logs = getTodayWorkLogs();
    return NextResponse.json({ scannedCount: scanned.length, logs });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to scan git repositories" },
      { status: 500 }
    );
  }
}
