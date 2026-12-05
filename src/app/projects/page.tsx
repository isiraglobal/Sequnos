"use client";

import { useEffect, useState } from "react";

interface Project {
  id: number;
  name: string;
  path: string;
  description: string;
  tech_stack: string;
  audience_notes: string;
  company_page_url: string;
  last_scanned_at: string | null;
}

interface LearningExample {
  id: number;
  feedback_type: string;
  original_draft: string;
  final_draft: string;
  context_tags: string;
  created_at: string;
}

interface KnowledgeItem {
  id: number;
  category: "profile" | "goal" | "company" | "topic_history" | "network_note" | "rule";
  title: string;
  content: string;
  source: string;
  updated_at: string;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [learning, setLearning] = useState<LearningExample[]>([]);
  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>([]);
  const [kCategory, setKCategory] = useState<KnowledgeItem["category"]>("goal");
  const [kTitle, setKTitle] = useState("");
  const [kContent, setKContent] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = async () => {
    const [projRes, knowRes] = await Promise.all([
      fetch("/api/projects"),
      fetch("/api/knowledge"),
    ]);
    if (projRes.ok) {
      const data = await projRes.json();
      setProjects(data.projects || []);
      setLearning(data.learning || []);
    }
    if (knowRes.ok) {
      const kd = await knowRes.json();
      setKnowledge(kd.knowledge || []);
    }
  };

  const addKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kTitle.trim() || !kContent.trim()) return;
    await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: kCategory, title: kTitle, content: kContent }),
    });
    setKTitle("");
    setKContent("");
    await load();
  };

  const deleteKnowledge = async (id: number) => {
    await fetch(`/api/knowledge?id=${id}`, { method: "DELETE" });
    await load();
  };

  useEffect(() => {
    void load();
  }, []);

  const saveProject = async (p: Project) => {
    setSavingId(p.id);
    await fetch("/api/projects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: p.id,
        description: p.description,
        audience_notes: p.audience_notes,
        company_page_url: p.company_page_url,
      }),
    });
    setSavingId(null);
    await load();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-white">Account Knowledge Base, Projects &amp; Learning</h1>
        <p className="text-sm text-zinc-400">
          Sequnos syncs your LinkedIn profile, tracks your local repositories, and uses this Knowledge Base to keep every post, comment, and reply relevant.
        </p>
      </div>

      {/* Account Knowledge Base */}
      <div className="space-y-4">
        <h2 className="text-base font-semibold text-zinc-200">Account Knowledge Base</h2>
        <form onSubmit={addKnowledge} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <select
              value={kCategory}
              onChange={(e) => setKCategory(e.target.value as KnowledgeItem["category"])}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
            >
              <option value="goal">Goal</option>
              <option value="profile">Profile</option>
              <option value="company">Company</option>
              <option value="rule">Rule / Boundary</option>
              <option value="network_note">Network Note</option>
            </select>
            <input
              type="text"
              placeholder="Title (e.g. Current Focus)"
              value={kTitle}
              onChange={(e) => setKTitle(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white md:col-span-2"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Details Sequnos should always keep in mind..."
            value={kContent}
            onChange={(e) => setKContent(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
          >
            Add to Knowledge Base
          </button>
        </form>

        {knowledge.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No knowledge entries yet. Start a daily session to auto-sync your LinkedIn profile or add goals/rules above.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {knowledge.map((k) => (
              <div key={k.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-300">
                    {k.category} • {k.source}
                  </span>
                  <button
                    onClick={() => deleteKnowledge(k.id)}
                    className="text-zinc-500 hover:text-red-400"
                  >
                    Remove
                  </button>
                </div>
                <div className="font-semibold text-white pt-1">{k.title}</div>
                <div className="text-zinc-300">{k.content}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-base font-semibold text-zinc-200">Tracked Projects</h2>
        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-sm text-zinc-400">
            No projects discovered yet. Run &quot;Scan Git Repos&quot; from the Command Center.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((p) => (
              <div key={p.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-emerald-400">{p.name}</div>
                  <span className="text-[11px] text-zinc-500">{p.tech_stack}</span>
                </div>
                <div className="text-xs font-mono text-zinc-500 truncate">{p.path}</div>
                <textarea
                  rows={2}
                  value={p.description}
                  onChange={(e) =>
                    setProjects((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, description: e.target.value } : x))
                    )
                  }
                  placeholder="Project summary for LinkedIn context..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-200"
                />
                <input
                  type="text"
                  value={p.audience_notes}
                  onChange={(e) =>
                    setProjects((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, audience_notes: e.target.value } : x))
                    )
                  }
                  placeholder="Target audience notes (e.g. DevTools founders, AI engineers)"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
                />
                <button
                  onClick={() => saveProject(p)}
                  disabled={savingId === p.id}
                  className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
                >
                  {savingId === p.id ? "Saving..." : "Save Project Context"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-zinc-200">Learned Style &amp; Feedback Memory</h2>
        {learning.length === 0 ? (
          <p className="text-sm text-zinc-400">
            No feedback recorded yet. Edit, approve, or skip generated drafts to teach Sequnos your style.
          </p>
        ) : (
          <div className="space-y-2.5">
            {learning.map((ex) => (
              <div key={ex.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-medium text-indigo-300">
                    {ex.feedback_type}
                  </span>
                  <span className="text-zinc-500">{ex.created_at}</span>
                </div>
                <div className="text-zinc-400">Original: {ex.original_draft.slice(0, 180)}</div>
                {ex.final_draft && (
                  <div className="text-emerald-300">Preferred: {ex.final_draft.slice(0, 200)}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
