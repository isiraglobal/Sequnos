"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

interface Niche {
  id: number;
  name: string;
  keywords_json: string;
  persona_notes: string;
  enabled: number;
}

export default function NichesPage() {
  const [niches, setNiches] = useState<Niche[]>([]);
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState("");
  const [personaNotes, setPersonaNotes] = useState("");

  const load = async () => {
    const res = await fetch("/api/niches");
    if (res.ok) {
      const data = await res.json();
      setNiches(data.niches || []);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const addNiche = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await fetch("/api/niches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        keywords: keywords
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        personaNotes,
      }),
    });
    setName("");
    setKeywords("");
    setPersonaNotes("");
    await load();
  };

  const toggleNiche = async (n: Niche) => {
    await fetch("/api/niches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: n.id, enabled: n.enabled !== 1 }),
    });
    await load();
  };

  const deleteNiche = async (id: number) => {
    await fetch(`/api/niches?id=${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Target Niches</h1>
        <p className="text-sm text-zinc-400">
          Define the communities and search keywords Sequnos uses to keep your LinkedIn warm and grow relevant connections.
        </p>
      </div>

      <form onSubmit={addNiche} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <input
            type="text"
            placeholder="Niche name (e.g. AI Agents & DevTools)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Comma-separated keywords (e.g. AI agents, TypeScript, Playwright)"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
        </div>
        <input
          type="text"
          placeholder="Optional persona notes (e.g. Engage with founders building local-first developer tools)"
          value={personaNotes}
          onChange={(e) => setPersonaNotes(e.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" />
          Add Niche
        </button>
      </form>

      <div className="space-y-3">
        {niches.map((n) => (
          <div
            key={n.id}
            className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
          >
            <div>
              <div className="font-semibold text-white">{n.name}</div>
              <div className="text-xs text-zinc-400">Keywords: {n.keywords_json}</div>
              {n.persona_notes && <div className="text-xs text-zinc-500 mt-0.5">{n.persona_notes}</div>}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleNiche(n)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  n.enabled === 1
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-zinc-800 text-zinc-400"
                }`}
              >
                {n.enabled === 1 ? "Enabled" : "Paused"}
              </button>
              <button
                onClick={() => deleteNiche(n.id)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
