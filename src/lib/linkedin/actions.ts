import type Database from "better-sqlite3";
import type { Page } from "playwright";
import { formatKnowledgeContext, formatLearningGuidance, upsertKnowledge } from "../ai/learner";
import { generateWithNim } from "../ai/nim-client";
import {
  buildCommentMessages,
  buildConnectionNoteMessages,
  buildProfileQualityMessages,
  buildReplyMessages,
} from "../ai/prompts";
import type { AppSettings, NicheRecord, PostDraftRecord } from "../db";
import { humanDelay, humanScroll, humanType } from "./browser";
import { clickWithCursor, moveCursorToLocator, setCursorThought } from "./cursor-overlay";

export interface ActionContext {
  page: Page;
  db: Database.Database;
  sessionId: number;
  settings: AppSettings;
  budget: Record<string, number>;
  shouldStop: () => boolean;
  log: (message: string) => void;
}

function recordInteraction(
  ctx: ActionContext,
  entry: {
    actionType: "like" | "comment" | "connect" | "reply" | "post";
    targetUrl: string;
    targetAuthor: string;
    content: string;
    status: "pending_approval" | "approved" | "completed" | "skipped" | "failed";
  }
) {
  ctx.db
    .prepare(
      `INSERT INTO interactions (session_id, action_type, target_url, target_author, content, status)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      ctx.sessionId,
      entry.actionType,
      entry.targetUrl,
      entry.targetAuthor,
      entry.content,
      entry.status
    );

  if (entry.status === "completed" || entry.status === "approved") {
    ctx.budget[entry.actionType] = (ctx.budget[entry.actionType] || 0) + 1;
  }
}

export async function syncAccountKnowledge(ctx: ActionContext): Promise<void> {
  if (ctx.shouldStop()) return;
  ctx.log("Syncing LinkedIn profile into Account Knowledge Base...");
  await setCursorThought(ctx.page, "Syncing profile into Knowledge Base...");
  try {
    await ctx.page.goto("https://www.linkedin.com/in/me/", {
      waitUntil: "domcontentloaded",
      timeout: 25000,
    });
    await humanDelay(1800, 2800);

    await ctx.page.locator("main h1, main h2").first().waitFor({ state: "visible", timeout: 4000 }).catch(() => {});

    const name =
      (await ctx.page.locator("main h1, main h2").first().textContent({ timeout: 2500 }).catch(() => ""))?.trim() || "";
    const headlineRaw =
      (
        await ctx.page
          .locator("main div.text-body-medium.break-words, main [data-generated-suggestion-target]")
          .first()
          .textContent({ timeout: 2500 })
          .catch(() => "")
      )?.trim() || "";
    const headline = /^(he\/him|she\/her|they\/them)$/i.test(headlineRaw) ? "" : headlineRaw;

    if (name) {
      upsertKnowledge(
        {
          category: "profile",
          title: "LinkedIn Account Name",
          content: name,
          source: "auto_scraped",
        },
        ctx.db
      );
    }
    if (headline) {
      upsertKnowledge(
        {
          category: "profile",
          title: "LinkedIn Headline",
          content: headline,
          source: "auto_scraped",
        },
        ctx.db
      );
    }
    if (name || headline) {
      ctx.log(`Knowledge Base synced: ${name}${headline ? ` — ${headline.slice(0, 80)}` : ""}`);
    } else {
      ctx.log("Profile header not detected; keeping existing Knowledge Base.");
    }
  } catch (err) {
    ctx.log(`Skipped profile sync: ${(err as Error).message}`);
  }
}

export async function publishApprovedDraft(
  ctx: ActionContext,
  draft: PostDraftRecord
): Promise<boolean> {
  const finalContent = (draft.user_edited_content || draft.content).trim();
  if (!finalContent) return false;

  const targetUrl =
    draft.target_type === "company" && draft.company_page_url
      ? draft.company_page_url
      : "https://www.linkedin.com/feed/";

  ctx.log(`Navigating to ${draft.target_type} target (${targetUrl}) to publish approved post...`);
  await ctx.page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
  await humanDelay(2000, 3500);

  const startPostBtn = ctx.page
    .locator(
      'button:has-text("Start a post"), button:has-text("Create a post"), [aria-label*="Start a post"]'
    )
    .first();

  const visible = await startPostBtn.isVisible({ timeout: 6000 }).catch(() => false);
  if (!visible) {
    ctx.log("Could not locate 'Start a post' button on the page.");
    recordInteraction(ctx, {
      actionType: "post",
      targetUrl,
      targetAuthor: draft.target_type,
      content: finalContent.slice(0, 200),
      status: "failed",
    });
    return false;
  }

  await clickWithCursor(ctx.page, startPostBtn, "Opening post composer...");
  await humanDelay(1200, 2000);

  const editor = ctx.page.locator('[role="textbox"][contenteditable="true"]').first();
  await editor.waitFor({ state: "visible", timeout: 8000 });
  await moveCursorToLocator(ctx.page, editor, "Typing approved post...");
  await humanType(editor, finalContent);
  await humanDelay(1200, 2200);

  const postBtn = ctx.page
    .locator('button.share-actions__primary-action, button:has-text("Post")')
    .last();

  const canPost = await postBtn.isEnabled({ timeout: 4000 }).catch(() => false);
  if (!canPost) {
    ctx.log("Post submit button was not enabled.");
    return false;
  }

  await clickWithCursor(ctx.page, postBtn, "Publishing approved post...");
  await humanDelay(2500, 4000);

  ctx.db
    .prepare(`UPDATE post_drafts SET status = 'posted', updated_at = datetime('now') WHERE id = ?`)
    .run(draft.id);

  recordInteraction(ctx, {
    actionType: "post",
    targetUrl,
    targetAuthor: draft.target_type,
    content: finalContent,
    status: "completed",
  });

  upsertKnowledge(
    {
      category: "topic_history",
      title: `Post ${new Date().toISOString().slice(0, 10)} (${draft.target_type})`,
      content: finalContent.slice(0, 260),
      source: "ai_learned",
    },
    ctx.db
  );

  ctx.log(`Published ${draft.target_type} post successfully.`);
  return true;
}

async function findFeedPosts(page: Page) {
  const legacySelectors = [
    "div.feed-shared-update-v2",
    '[data-urn^="urn:li:activity:"]',
    '[data-view-name="feed-full-update"]',
    "div.occludable-update",
  ];

  await page
    .locator(
      [
        ...legacySelectors,
        'button[aria-label*="Reaction button state:"]',
        'button[aria-label*="Like"]',
      ].join(", ")
    )
    .first()
    .waitFor({ state: "visible", timeout: 10000 })
    .catch(() => {});

  for (const sel of legacySelectors) {
    const loc = page.locator(sel);
    if ((await loc.count()) > 0) {
      return loc;
    }
  }

  // LinkedIn's newer React feed (/feed/foryou/) renders cards without data-urn or feed-shared-update-v2;
  // locate the largest ancestor div that contains exactly ONE post control menu button.
  const reactCards = page.locator(
    'xpath=//button[contains(@aria-label,"Open control menu for post by")]/ancestor::div[count(.//button[contains(@aria-label,"Open control menu for post by")])=1][last()]'
  );
  if ((await reactCards.count()) > 0) {
    return reactCards;
  }

  return page.locator(
    'xpath=//button[contains(@aria-label,"Reaction button state:")]/ancestor::div[count(.//button[contains(@aria-label,"Reaction button state:")])=1][last()]'
  );
}

const EXCLUDED_REGION_RE =
  /\b(pakistan|lahore|karachi|islamabad|rawalpindi|faisalabad|peshawar|bangladesh|dhaka|chittagong|sylhet|india|bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|rajasthan|kochi|indore|surat|chandigarh|lucknow)\b/i;

const LOW_SIGNAL_PROFILE_RE =
  /\b(fresher|aspiring|open to work|seeking opportunities|bca|mca|b\.?tech student|undergraduate)\b/i;

function isExcludedCandidate(text: string): boolean {
  return EXCLUDED_REGION_RE.test(text) || LOW_SIGNAL_PROFILE_RE.test(text);
}

export async function warmFeedAndConnections(ctx: ActionContext): Promise<void> {
  if (ctx.shouldStop()) return;
  ctx.log("Warming up LinkedIn home feed & connections...");
  await setCursorThought(ctx.page, "Opening LinkedIn home feed...");
  await ctx.page.goto("https://www.linkedin.com/feed/", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await setCursorThought(ctx.page, "Scrolling feed to read recent posts...");
  await humanDelay(2000, 3500);
  await humanScroll(ctx.page, 2);

  const posts = await findFeedPosts(ctx.page);
  const count = Math.min(await posts.count(), 6);
  ctx.log(`Scanning ${count} visible feed posts from connections/network...`);
  await setCursorThought(ctx.page, `Found ${count} feed posts — analyzing...`);

  const learningGuidance = formatLearningGuidance(ctx.db);
  const knowledgeContext = formatKnowledgeContext(ctx.db);
  let commentedThisPass = false;

  for (let i = 0; i < count; i++) {
    if (ctx.shouldStop()) break;
    const likesDone = ctx.budget.like >= ctx.settings.maxLikesPerDay;
    const commentsDone = ctx.budget.comment >= ctx.settings.maxCommentsPerDay || commentedThisPass;
    if (likesDone && commentsDone) {
      ctx.log("Daily like & comment caps reached for this pass.");
      break;
    }

    const post = posts.nth(i);
    await post.scrollIntoViewIfNeeded().catch(() => {});
    await moveCursorToLocator(ctx.page, post, `Reading post #${i + 1}...`);
    await humanDelay(800, 1500);

    const menuLabel = await post
      .locator('button[aria-label^="Open control menu for post by "]')
      .first()
      .getAttribute("aria-label", { timeout: 1500 })
      .catch(() => null);

    const author =
      menuLabel?.replace("Open control menu for post by ", "").trim() ||
      (
        await post
          .locator(
            ".update-components-actor__title span[aria-hidden='true'], a[href*='/in/'] span[aria-hidden='true'], a[href*='/company/'] span[aria-hidden='true']"
          )
          .first()
          .textContent({ timeout: 1500 })
          .catch(() => "")
      )?.trim() ||
      "Connection";

    const text =
      (
        await post
          .locator(
            ".feed-shared-inline-show-more-text, .update-components-text, [data-test-id='main-feed-activity-card__commentary'], span[dir='ltr']"
          )
          .first()
          .textContent({ timeout: 1500 })
          .catch(() => "")
      )?.trim() ||
      (await post.innerText({ timeout: 1500 }).catch(() => "")).trim().slice(0, 600);

    if (!text || text.length < 40 || /\bPromoted\b/.test(text.slice(0, 140))) {
      await setCursorThought(ctx.page, "Skipping promoted/empty post...");
      continue;
    }

    // Focused meaningful commenting: when commenting on a post, do ONLY that (no other actions)
    if (!commentedThisPass && ctx.budget.comment < ctx.settings.maxCommentsPerDay && text.length >= 90) {
      try {
        await setCursorThought(ctx.page, `Reading ${author}'s post carefully for a meaningful comment...`);
        const commentText = await generateWithNim(
          buildCommentMessages({
            postAuthor: author,
            postText: text,
            nicheName: "Connections & Engineering",
            voiceTone: ctx.settings.voiceTone,
            learningGuidance,
            knowledgeContext,
          }),
          { maxTokens: 240 }
        );

        if (commentText.trim().toUpperCase() === "SKIP") {
          await setCursorThought(ctx.page, `Post by ${author} not worth commenting on — skipping.`);
          continue;
        }

        const commentBtn = post.locator('button[aria-label*="Comment"], button:has-text("Comment")').first();
        if (await commentBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await clickWithCursor(
            ctx.page,
            commentBtn,
            `Focusing on comment for ${author}: "${commentText.slice(0, 65)}..."`
          );
          await humanDelay(1000, 1700);
          const commentBox = post.locator('[role="textbox"][contenteditable="true"]').first();
          if (await commentBox.isVisible({ timeout: 2500 }).catch(() => false)) {
            await moveCursorToLocator(ctx.page, commentBox, "Typing meaningful comment...");
            await humanType(commentBox, commentText);
            await humanDelay(1000, 1700);
            const submitComment = post
              .locator("button.comments-comment-box__submit-button--cr, button:has-text('Comment')")
              .last();
            if (await submitComment.isVisible({ timeout: 2000 }).catch(() => false)) {
              await clickWithCursor(ctx.page, submitComment, "Submitting comment...");
              recordInteraction(ctx, {
                actionType: "comment",
                targetUrl: ctx.page.url(),
                targetAuthor: author,
                content: commentText,
                status: "completed",
              });
              ctx.log(`Commented on ${author}'s post: "${commentText.slice(0, 75)}..."`);
              commentedThisPass = true;
              await humanDelay(1800, 3000);
              continue;
            }
          }
        }
      } catch (err) {
        ctx.log(`Skipped comment generation: ${(err as Error).message}`);
      }
    }

    // Like the post if not already liked and under daily cap
    if (ctx.budget.like < ctx.settings.maxLikesPerDay) {
      const likeBtn = post
        .locator(
          'button[aria-label="Reaction button state: no reaction"], button[aria-label*="Like"][aria-pressed="false"], button[aria-label*="React Like"][aria-pressed="false"]'
        )
        .first();
      if (await likeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await clickWithCursor(ctx.page, likeBtn, `Liking ${author}'s post...`);
        recordInteraction(ctx, {
          actionType: "like",
          targetUrl: ctx.page.url(),
          targetAuthor: author,
          content: text.slice(0, 140),
          status: "completed",
        });
        ctx.log(`Liked feed post by ${author}`);
        await humanDelay(1200, 2400);
      }
    }
  }
}

export async function networkInNiche(ctx: ActionContext, niche: NicheRecord): Promise<void> {
  if (ctx.shouldStop()) return;
  let keywords: string[] = [];
  try {
    keywords = JSON.parse(niche.keywords_json) as string[];
  } catch {
    keywords = [];
  }
  const keyword = keywords[Math.floor(Math.random() * keywords.length)] || niche.name;
  ctx.log(`Networking in niche "${niche.name}" using keyword "${keyword}"...`);

  const searchUrl = `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(
    keyword
  )}&sortBy=%22date_posted%22`;

  await ctx.page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
  await humanDelay(2200, 3800);
  await humanScroll(ctx.page, 2);

  const results = await findFeedPosts(ctx.page);
  const count = Math.min(await results.count(), 4);

  for (let i = 0; i < count; i++) {
    if (ctx.shouldStop() || ctx.budget.like >= ctx.settings.maxLikesPerDay) break;
    const item = results.nth(i);
    await item.scrollIntoViewIfNeeded().catch(() => {});
    await humanDelay(900, 1800);

    const author =
      (
        await item
          .locator(
            ".update-components-actor__title span[aria-hidden='true'], a[href*='/in/'] span[aria-hidden='true'], a[href*='/company/'] span[aria-hidden='true']"
          )
          .first()
          .textContent()
          .catch(() => "")
      )?.trim() || "Niche Builder";

    const likeBtn = item
      .locator(
        'button[aria-label="Reaction button state: no reaction"], button[aria-label*="Like"][aria-pressed="false"], button[aria-label*="React Like"][aria-pressed="false"]'
      )
      .first();
    if (await likeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await clickWithCursor(ctx.page, likeBtn, `Niche (${keyword}): liking ${author}...`);
      recordInteraction(ctx, {
        actionType: "like",
        targetUrl: searchUrl,
        targetAuthor: author,
        content: `Niche: ${niche.name} (${keyword})`,
        status: "completed",
      });
      ctx.log(`Liked niche post by ${author} (${keyword})`);
      await humanDelay(1500, 2800);
    }
  }

  // Optionally send 1 high-signal, geographically filtered connection request in this niche
  if (!ctx.shouldStop() && ctx.budget.connect < ctx.settings.maxConnectsPerDay) {
    const peopleUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
      keyword
    )}`;
    await setCursorThought(ctx.page, `Searching high-signal people in "${keyword}"...`);
    await ctx.page.goto(peopleUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await humanDelay(2000, 3400);

    const connectButtons = ctx.page.locator('button:has-text("Connect"), button[aria-label^="Invite "]');
    const btnCount = Math.min(await connectButtons.count(), 5);
    const knowledgeContext = formatKnowledgeContext(ctx.db);

    for (let i = 0; i < btnCount; i++) {
      if (ctx.shouldStop()) break;
      const connectBtn = connectButtons.nth(i);
      if (!(await connectBtn.isVisible({ timeout: 1500 }).catch(() => false))) continue;

      const card = connectBtn.locator("xpath=ancestor::li[1]");
      const cardText = (await card.innerText({ timeout: 2000 }).catch(() => "")).trim();
      const targetName =
        (await card.locator('span[aria-hidden="true"]').first().textContent({ timeout: 2000 }).catch(() => ""))?.trim() ||
        "Builder";
      const targetHeadline =
        (await card.locator(".entity-result__primary-subtitle").first().textContent({ timeout: 2000 }).catch(() => ""))?.trim() ||
        keyword;

      if (isExcludedCandidate(`${targetName} ${targetHeadline} ${cardText}`)) {
        ctx.log(`Skipped ${targetName} (excluded region or low-signal profile).`);
        await setCursorThought(ctx.page, `Skipping ${targetName} (region/quality filter)...`);
        continue;
      }

      try {
        await moveCursorToLocator(ctx.page, connectBtn, `NIM vetting ${targetName}...`);
        const [verdict, note] = await Promise.all([
          generateWithNim(
            buildProfileQualityMessages({
              targetName,
              targetHeadline,
              cardText,
              nicheName: niche.name,
              knowledgeContext,
            }),
            { maxTokens: 20, temperature: 0.1 }
          ),
          generateWithNim(
            buildConnectionNoteMessages({
              targetName,
              targetHeadline,
              nicheName: niche.name,
              voiceTone: ctx.settings.voiceTone,
              knowledgeContext,
            }),
            { maxTokens: 160 }
          ),
        ]);

        if (!/^YES\b/i.test(verdict.trim())) {
          ctx.log(`NIM quality filter skipped ${targetName} (${targetHeadline.slice(0, 60)}).`);
          continue;
        }

        await clickWithCursor(ctx.page, connectBtn, `Connecting with ${targetName}...`);
        await humanDelay(900, 1600);
        const addNoteBtn = ctx.page.locator('button:has-text("Add a note")').first();
        if (await addNoteBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
          await clickWithCursor(ctx.page, addNoteBtn, "Adding personalized note...");
          await humanDelay(600, 1200);
          const noteArea = ctx.page.locator("textarea#custom-message").first();
          await moveCursorToLocator(ctx.page, noteArea, `Typing note: "${note.slice(0, 60)}..."`);
          await humanType(noteArea, note.slice(0, 290));
          await humanDelay(800, 1400);
          const sendBtn = ctx.page.locator('button:has-text("Send")').first();
          if (await sendBtn.isEnabled({ timeout: 2000 }).catch(() => false)) {
            await clickWithCursor(ctx.page, sendBtn, `Sending invite to ${targetName}...`);
            recordInteraction(ctx, {
              actionType: "connect",
              targetUrl: peopleUrl,
              targetAuthor: targetName,
              content: note.slice(0, 290),
              status: "completed",
            });
            ctx.log(`Sent connection request to ${targetName} (${niche.name})`);
            break;
          }
        }
      } catch (err) {
        ctx.log(`Skipped connection request: ${(err as Error).message}`);
      }
    }
  }
}

export async function scanRepliesAndQueueDrafts(ctx: ActionContext): Promise<void> {
  if (ctx.shouldStop()) return;

  // Check navbar Messaging badge first so we never open Messaging if there are 0 unread replies
  const msgNav = ctx.page.locator('a[href*="/messaging/"], button[aria-label*="Messaging"]').first();
  const navLabel = (await msgNav.getAttribute("aria-label", { timeout: 2000 }).catch(() => "")) || "";
  const hasUnreadBadge =
    /[1-9]\d*\s+new\s+notification/i.test(navLabel) ||
    (await ctx.page.locator('a[href*="/messaging/"] .notification-badge__count').count().catch(() => 0)) > 0;

  if (navLabel && !hasUnreadBadge) {
    ctx.log("No unread messages on Messaging badge — skipping chats.");
    await setCursorThought(ctx.page, "No unread chats — skipping Messaging.");
    return;
  }

  ctx.log("Unread message badge detected — checking LinkedIn messaging...");
  await setCursorThought(ctx.page, "Checking unread messages...");
  await ctx.page.goto("https://www.linkedin.com/messaging/", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await humanDelay(2000, 3200);

  const unreadThreads = ctx.page.locator("li.msg-conversation-listitem--unread, li.msg-conversation-card--unread");
  const count = Math.min(await unreadThreads.count(), 3);
  if (count === 0) {
    ctx.log("No unread message threads found — returning to feed.");
    await setCursorThought(ctx.page, "No unread threads — returning to feed...");
    await ctx.page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
    return;
  }

  const learningGuidance = formatLearningGuidance(ctx.db);

  for (let i = 0; i < count; i++) {
    if (ctx.shouldStop()) break;
    const thread = unreadThreads.nth(i);
    await clickWithCursor(ctx.page, thread, `Opening unread thread #${i + 1}...`);
    await humanDelay(1200, 2000);

    const senderName =
      (await ctx.page.locator(".msg-entity-lockup__entity-title").first().textContent({ timeout: 2500 }).catch(() => ""))?.trim() ||
      "Connection";
    const lastMessage =
      (await ctx.page.locator(".msg-s-event-listitem__body").last().textContent({ timeout: 2500 }).catch(() => ""))?.trim() ||
      "";

    if (!lastMessage) continue;

    try {
      await setCursorThought(ctx.page, `NIM drafting reply to ${senderName}...`);
      const replyDraft = await generateWithNim(
        buildReplyMessages({
          senderName,
          incomingText: lastMessage,
          context: "LinkedIn Direct Message",
          voiceTone: ctx.settings.voiceTone,
          learningGuidance,
          knowledgeContext: formatKnowledgeContext(ctx.db),
        }),
        { maxTokens: 200 }
      );

      recordInteraction(ctx, {
        actionType: "reply",
        targetUrl: ctx.page.url(),
        targetAuthor: senderName,
        content: `Incoming: "${lastMessage.slice(0, 120)}"\nSuggested Reply: ${replyDraft}`,
        status: "pending_approval",
      });
      ctx.log(`Queued reply draft for ${senderName} (awaiting your approval in dashboard).`);
    } catch (err) {
      ctx.log(`Could not draft reply for ${senderName}: ${(err as Error).message}`);
    }
  }
}
