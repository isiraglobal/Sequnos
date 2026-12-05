import { NextResponse } from "next/server";
import { getNimApiKey } from "@/lib/config";
import { getDb, getSettings, updateSettings, type AppSettings } from "@/lib/db";

export async function GET() {
  const settings = getSettings(getDb());
  return NextResponse.json({
    settings,
    nimConfigured: Boolean(getNimApiKey()),
  });
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as Partial<AppSettings>;
    const updated = updateSettings(body, getDb());
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to save settings" },
      { status: 500 }
    );
  }
}
