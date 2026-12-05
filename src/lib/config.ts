import os from "node:os";
import path from "node:path";

function expandHome(inputPath: string): string {
  if (inputPath === "~") {
    return os.homedir();
  }
  if (inputPath.startsWith("~/") || inputPath.startsWith("~\\")) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

export function getDataDir(): string {
  const raw = process.env.SEQUNOS_DATA_DIR?.trim();
  return raw ? expandHome(raw) : path.join(os.homedir(), ".sequnos");
}

export function getDbPath(): string {
  return path.join(getDataDir(), "sequnos.db");
}

export function getChromeProfileDir(): string {
  return path.join(getDataDir(), "chrome-profile");
}

export function getDefaultScanDirs(): string[] {
  const raw = process.env.SEQUNOS_SCAN_DIRS?.trim();
  if (!raw) {
    return [path.join(os.homedir(), "Documents", "Repos")];
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(expandHome);
}

export function getNimApiKey(): string {
  return process.env.NVIDIA_API_KEY?.trim() || "";
}

export function getDefaultNimModel(): string {
  return process.env.NVIDIA_NIM_MODEL?.trim() || "nvidia/nemotron-3.5-lightning-30b-a3b";
}
