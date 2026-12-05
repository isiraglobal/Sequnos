"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  KeyRound,
  X,
} from "lucide-react";

const DISMISS_STORAGE_KEY = "sequnos.onboarding.dismissed";

export interface OnboardingBannerProps {
  onOpenBrowser?: () => void | Promise<void>;
}

interface SetupStatus {
  loading: boolean;
  nimConfigured: boolean;
  scanDirs: string[];
}

export function OnboardingBanner({ onOpenBrowser }: OnboardingBannerProps) {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [status, setStatus] = useState<SetupStatus>({
    loading: true,
    nimConfigured: false,
    scanDirs: [],
  });
  const [openingBrowser, setOpeningBrowser] = useState(false);
  const [browserMessage, setBrowserMessage] = useState<string | null>(null);
  const [browserError, setBrowserError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    try {
      if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1") {
        setDismissed(true);
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    let cancelled = false;
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setStatus({
          loading: false,
          nimConfigured: Boolean(data.nimConfigured),
          scanDirs: Array.isArray(data.settings?.scanDirs) ? data.settings.scanDirs : [],
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatus((prev) => ({ ...prev, loading: false }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage access errors
    }
  };

  const handleLoginClick = async () => {
    setOpeningBrowser(true);
    setBrowserError(null);
    setBrowserMessage(null);
    try {
      if (onOpenBrowser) {
        await onOpenBrowser();
      } else {
        const res = await fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "open_browser" }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to open browser");
        }
      }
      setBrowserMessage("Browser opened. Sign in to LinkedIn in the Chromium window.");
    } catch (err) {
      setBrowserError((err as Error).message || "Could not launch browser");
    } finally {
      setOpeningBrowser(false);
    }
  };

  if (!mounted || dismissed) {
    return null;
  }

  const hasScanDirs = status.scanDirs.length > 0;

  return (
    <section
      aria-label="First-run setup checklist"
      className="rounded-xl border border-emerald-500/25 bg-zinc-900/90 p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/30">
              Setup Checklist
            </span>
            <h2 className="text-sm font-semibold text-white">
              Get Sequnos ready for your workspace
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Complete these quick steps to generate posts from your local git commits and run headed LinkedIn sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss setup checklist"
          className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {/* 1. NVIDIA_API_KEY status */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
              <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
              <span>NVIDIA NIM API Key</span>
            </div>
            {status.loading ? (
              <span className="text-[11px] text-zinc-500">Checking...</span>
            ) : status.nimConfigured ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                Configured
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                <AlertCircle className="h-3 w-3" />
                Missing
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
            {status.nimConfigured
              ? "NVIDIA_API_KEY is active in your environment."
              : "Add NVIDIA_API_KEY in .env.local (from build.nvidia.com) and restart the server."}
          </p>
        </div>

        {/* 2. Git scan dir setup */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
              <FolderGit2 className="h-3.5 w-3.5 text-zinc-400" />
              <span>Git Scan Directory</span>
            </div>
            {status.loading ? (
              <span className="text-[11px] text-zinc-500">Checking...</span>
            ) : hasScanDirs ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                Ready
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                <AlertCircle className="h-3 w-3" />
                Not set
              </span>
            )}
          </div>
          <p className="mt-2 truncate text-[11px] text-zinc-400" title={status.scanDirs.join(", ")}>
            {hasScanDirs ? status.scanDirs.join(", ") : "No scan directories configured."}
          </p>
          <Link
            href="/settings"
            className="mt-2 inline-block text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
          >
            Configure in Settings →
          </Link>
        </div>

        {/* 3. LinkedIn login button */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-200">LinkedIn Session</span>
            <span className="text-[11px] text-zinc-500">Persistent profile</span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
            Sign in once in the headed Chromium browser to save your session locally.
          </p>
          <button
            type="button"
            onClick={handleLoginClick}
            disabled={openingBrowser}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {openingBrowser ? "Opening Browser..." : "Open Browser & Sign In"}
          </button>
          {browserMessage && (
            <p className="mt-1.5 text-[11px] text-emerald-400">{browserMessage}</p>
          )}
          {browserError && (
            <p className="mt-1.5 text-[11px] text-red-400">{browserError}</p>
          )}
        </div>
      </div>
    </section>
  );
}

export default OnboardingBanner;
