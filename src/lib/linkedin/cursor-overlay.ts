import type { Locator, Page } from "playwright";

const OVERLAY_ID = "sequnos-cursor-overlay";

async function ensureOverlay(page: Page): Promise<void> {
  if (page.isClosed()) return;
  await page
    .evaluate((id) => {
      if (document.getElementById(id)) return;

      const root = document.createElement("div");
      root.id = id;
      Object.assign(root.style, {
        position: "fixed",
        top: "0px",
        left: "0px",
        zIndex: "2147483647",
        pointerEvents: "none",
        transform: "translate3d(120px, 120px, 0)",
        transition: "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
        display: "flex",
        alignItems: "flex-start",
        gap: "8px",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      });

      const pointer = document.createElement("div");
      pointer.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 6px rgba(0,0,0,0.45));">
        <path d="M4 3L19 11.5L11.5 13.5L8.5 21L4 3Z" fill="#10b981" stroke="#ffffff" stroke-width="1.75" stroke-linejoin="round"/>
      </svg>`;

      const bubble = document.createElement("div");
      bubble.id = `${id}-bubble`;
      Object.assign(bubble.style, {
        marginTop: "14px",
        maxWidth: "280px",
        padding: "6px 10px",
        borderRadius: "10px",
        background: "rgba(9, 9, 11, 0.9)",
        color: "#f4f4f5",
        border: "1px solid rgba(16, 185, 129, 0.5)",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
        fontSize: "12px",
        lineHeight: "1.35",
        fontWeight: "500",
        backdropFilter: "blur(6px)",
        whiteSpace: "normal",
        wordBreak: "break-word",
      });
      bubble.textContent = "Sequnos ready...";

      root.appendChild(pointer);
      root.appendChild(bubble);
      document.documentElement.appendChild(root);
    }, OVERLAY_ID)
    .catch(() => {});
}

export async function setCursorThought(page: Page, thought: string): Promise<void> {
  try {
    if (page.isClosed()) return;
    await ensureOverlay(page);
    await page.evaluate(
      ({ id, text }) => {
        const bubble = document.getElementById(`${id}-bubble`);
        if (bubble) bubble.textContent = text;
      },
      { id: OVERLAY_ID, text: thought.slice(0, 140) }
    );
  } catch {
    // Never crash automation if page is navigating
  }
}

export async function moveCursorToPoint(
  page: Page,
  x: number,
  y: number,
  thought?: string
): Promise<void> {
  try {
    if (page.isClosed()) return;
    await ensureOverlay(page);
    await page.evaluate(
      ({ id, px, py, text }) => {
        const root = document.getElementById(id);
        const bubble = document.getElementById(`${id}-bubble`);
        if (root) {
          root.style.transform = `translate3d(${Math.round(px)}px, ${Math.round(py)}px, 0)`;
        }
        if (bubble && text) {
          bubble.textContent = text;
        }
      },
      { id: OVERLAY_ID, px: x, py: y, text: thought?.slice(0, 140) }
    );
    await new Promise((r) => setTimeout(r, 260));
  } catch {
    // Never crash automation
  }
}

export async function moveCursorToLocator(
  page: Page,
  locator: Locator,
  thought?: string
): Promise<void> {
  try {
    if (page.isClosed()) return;
    const box = await locator.boundingBox({ timeout: 1500 }).catch(() => null);
    if (box) {
      await moveCursorToPoint(page, box.x + box.width / 2, box.y + box.height / 2, thought);
    } else if (thought) {
      await setCursorThought(page, thought);
    }
  } catch {
    // Never crash automation
  }
}

export async function clickWithCursor(
  page: Page,
  locator: Locator,
  thought: string
): Promise<void> {
  await moveCursorToLocator(page, locator, thought);
  await locator.click();
}
