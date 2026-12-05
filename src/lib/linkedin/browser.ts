import fs from "node:fs";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";
import { getChromeProfileDir } from "../config";

const globalForBrowser = globalThis as unknown as {
  __sequnosContext?: BrowserContext;
  __sequnosLaunching?: Promise<BrowserContext>;
};

export async function getHeadedBrowserContext(): Promise<BrowserContext> {
  if (globalForBrowser.__sequnosContext) {
    try {
      // Verify context is still alive
      globalForBrowser.__sequnosContext.pages();
      return globalForBrowser.__sequnosContext;
    } catch {
      globalForBrowser.__sequnosContext = undefined;
    }
  }

  if (globalForBrowser.__sequnosLaunching) {
    return globalForBrowser.__sequnosLaunching;
  }

  const profileDir = getChromeProfileDir();
  fs.mkdirSync(profileDir, { recursive: true });

  globalForBrowser.__sequnosLaunching = chromium
    .launchPersistentContext(profileDir, {
      headless: false,
      viewport: { width: 1280, height: 840 },
      slowMo: 55,
      args: ["--disable-blink-features=AutomationControlled"],
    })
    .then((ctx) => {
      globalForBrowser.__sequnosContext = ctx;
      globalForBrowser.__sequnosLaunching = undefined;
      ctx.on("close", () => {
        globalForBrowser.__sequnosContext = undefined;
      });
      return ctx;
    })
    .catch((err) => {
      globalForBrowser.__sequnosLaunching = undefined;
      throw err;
    });

  return globalForBrowser.__sequnosLaunching;
}

export async function getActiveLinkedInPage(): Promise<Page> {
  const ctx = await getHeadedBrowserContext();
  const existing = ctx.pages().find((p) => !p.isClosed() && p.url().includes("linkedin.com"));
  if (existing) {
    await existing.bringToFront();
    return existing;
  }
  const page = ctx.pages().find((p) => !p.isClosed()) || (await ctx.newPage());
  await page.bringToFront();
  return page;
}

export async function closeHeadedBrowser(): Promise<void> {
  if (globalForBrowser.__sequnosContext) {
    await globalForBrowser.__sequnosContext.close().catch(() => {});
    globalForBrowser.__sequnosContext = undefined;
  }
}

export function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function humanDelay(minMs = 1200, maxMs = 3200): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, randomBetween(minMs, maxMs)));
}

export async function humanScroll(page: Page, scrolls = 2): Promise<void> {
  for (let i = 0; i < scrolls; i++) {
    const delta = randomBetween(350, 750);
    await page.mouse.wheel(0, delta);
    await humanDelay(900, 2100);
  }
}

export async function humanType(locator: Locator, text: string): Promise<void> {
  await locator.click();
  await humanDelay(250, 600);
  await locator.pressSequentially(text, { delay: randomBetween(28, 65) });
}

export async function ensureLinkedInLoggedIn(
  page: Page,
  onLog: (msg: string) => void
): Promise<boolean> {
  if (page.isClosed()) {
    throw new Error("Browser window was closed.");
  }

  if (!page.url().includes("linkedin.com")) {
    onLog("Navigating to LinkedIn in headed browser...");
    await page.goto("https://www.linkedin.com/feed/", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await humanDelay(1500, 2500);
  }

  const url = page.url();
  if (
    url.includes("/login") ||
    url.includes("/uas/") ||
    url.includes("/checkpoint") ||
    url.includes("/authwall") ||
    url.includes("/signup")
  ) {
    onLog("Please sign in to LinkedIn in the visible browser window. Sequnos will continue automatically once logged in.");
    return false;
  }

  const hasFeedNav = await page
    .locator('#global-nav-search, nav.global-nav, a[href*="/feed/"], button:has-text("Start a post")')
    .first()
    .isVisible({ timeout: 3500 })
    .catch(() => false);

  if (!hasFeedNav) {
    onLog("Waiting for LinkedIn sign-in in the visible browser window...");
    return false;
  }

  return true;
}
