"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";

interface Settings {
  dailySessionMinutes: number;
  maxLikesPerDay: number;
  maxCommentsPerDay: number;
  maxConnectsPerDay: number;
  maxRepliesPerDay: number;
  scanDirs: string[];
  ignoreProjects: string[];
  nimModel: string;
  companyPages: { name: string; url: string }[];
  voiceTone: string;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [scanDirsText, setScanDirsText] = useState("");
  const [ignoreProjectsText, setIgnoreProjectsText] = useState("");
  const [companyPagesText, setCompanyPagesText] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        const s = d.settings as Settings;
        setSettings(s);
        setScanDirsText((s.scanDirs || []).join(", "));
        setIgnoreProjectsText((s.ignoreProjects || []).join(", "));
        setCompanyPagesText(
          (s.companyPages || []).map((c) => `${c.name}|${c.url}`).join("\n")
        );
      });
  }, []);

  if (!settings) {
    return <div className="text-sm text-zinc-400">Loading settings...</div>;
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const companyPages = companyPagesText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, url] = line.split("|").map((x) => x.trim());
        return { name: name || "Company Page", url: url || "" };
      })
      .filter((c) => c.url);

    const payload: Settings = {
      ...settings,
      scanDirs: scanDirsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      ignoreProjects: ignoreProjectsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      companyPages,
    };

    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setSaved(true);
    }
  };

  return (
    <form onSubmit={save} className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Settings</h1>
        <p className="text-sm text-zinc-400">
          Configure NVIDIA NIM models, Git scan directories, Company Pages, and daily safety caps.
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
        <div>
          <label className="block text-xs font-medium text-zinc-300">NVIDIA NIM Model</label>
          <input
            type="text"
            value={settings.nimModel}
            onChange={(e) => setSettings({ ...settings, nimModel: e.target.value })}
            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300">
            Git Scan Directories (comma-separated)
          </label>
          <input
            type="text"
            value={scanDirsText}
            onChange={(e) => setScanDirsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300">
            Ignored Projects (comma-separated keywords)
          </label>
          <input
            type="text"
            value={ignoreProjectsText}
            onChange={(e) => setIgnoreProjectsText(e.target.value)}
            placeholder="internal-tool, client-nda, secret-repo"
            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300">
            Company Pages (one per line: Name|https://www.linkedin.com/company/...)
          </label>
          <textarea
            rows={3}
            value={companyPagesText}
            onChange={(e) => setCompanyPagesText(e.target.value)}
            placeholder="Sequnos|https://www.linkedin.com/company/123456/admin/"
            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300">Voice &amp; Tone</label>
          <textarea
            rows={2}
            value={settings.voiceTone}
            onChange={(e) => setSettings({ ...settings, voiceTone: e.target.value })}
            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Session (min)", "dailySessionMinutes"],
            ["Max Likes/Day", "maxLikesPerDay"],
            ["Max Comments/Day", "maxCommentsPerDay"],
            ["Max Connects/Day", "maxConnectsPerDay"],
          ].map(([label, key]) => (
            <div key={key}>
              <label className="block text-xs text-zinc-400">{label}</label>
              <input
                type="number"
                value={settings[key as keyof Settings] as number}
                onChange={(e) =>
                  setSettings({ ...settings, [key]: Number(e.target.value) || 0 })
                }
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-sm text-white"
              />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
          >
            <Save className="h-4 w-4" />
            Save Settings
          </button>
          {saved && <span className="text-xs text-emerald-400">Saved!</span>}
        </div>
      </div>
    </form>
  );
}
