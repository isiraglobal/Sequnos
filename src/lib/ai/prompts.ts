import type { ChatMessage } from "./nim-client";

const HUMAN_WRITING_RULES = [
  "- Write like a real developer typing naturally, NOT like an AI.",
  "- Keep it casual, direct, and slightly imperfect. Never sound overly polished or dramatic.",
  "- NEVER use em-dashes (—), en-dashes (–), or double hyphens (--). Use commas or periods instead.",
  "- NEVER use AI clichés ('game-changer', 'delve', 'testament', 'elevate', 'unlock', 'resonate', 'here is the thing', 'it is not just X, it is Y').",
].join("\n");

export function buildDailyPostMessages(params: {
  workSummary: string;
  projectsContext: string;
  learningGuidance: string;
  knowledgeContext?: string;
  voiceTone: string;
  targetType: "personal" | "company";
  companyName?: string;
}): ChatMessage[] {
  const targetDesc =
    params.targetType === "company"
      ? `a LinkedIn Company Page update${params.companyName ? ` for "${params.companyName}"` : ""}`
      : "a personal LinkedIn post from the builder's perspective";

  return [
    {
      role: "system",
      content: [
        `You are Sequnos, a ghostwriter for a software builder. Write ${targetDesc}.`,
        `Voice & tone: ${params.voiceTone}`,
        "Rules:",
        "- Ground the post strictly in the actual engineering work done today.",
        "- Do NOT invent metrics, fake benchmarks, or buzzwords ('thrilled to announce', 'game-changer', 'delve').",
        "- Keep it crisp (90-160 words), scannable, with a real technical takeaway or question for peers.",
        HUMAN_WRITING_RULES,
        "- Output ONLY the post text, ready to publish.",
        "",
        params.knowledgeContext || "",
        "",
        params.learningGuidance,
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      role: "user",
      content: [
        "### Active Projects Context",
        params.projectsContext || "No project descriptions yet.",
        "",
        "### Today's Engineering Work (Git Activity)",
        params.workSummary,
      ].join("\n"),
    },
  ];
}

export function buildCommentMessages(params: {
  postAuthor: string;
  postText: string;
  nicheName: string;
  voiceTone: string;
  learningGuidance: string;
  knowledgeContext?: string;
}): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You write thoughtful, high-signal LinkedIn comments for a senior software builder.",
        `Voice & tone: ${params.voiceTone}`,
        "Rules:",
        "- 1 to 2 sentences max. Add a real technical observation or quick question.",
        "- Reference a concrete detail from the post so it feels genuinely human.",
        "- NEVER write generic praise ('Great post!', 'Totally agree!', 'Thanks for sharing!', 'Love this!').",
        HUMAN_WRITING_RULES,
        "- If the post is pure engagement-bait, fluff, or has no substance to reply to, output ONLY: SKIP",
        "- Otherwise output ONLY the comment text.",
        "",
        params.knowledgeContext || "",
        "",
        params.learningGuidance,
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      role: "user",
      content: `Niche: ${params.nicheName}\nAuthor: ${params.postAuthor}\nPost:\n${params.postText.slice(0, 1200)}`,
    },
  ];
}

export function buildProfileQualityMessages(params: {
  targetName: string;
  targetHeadline: string;
  cardText: string;
  nicheName: string;
  knowledgeContext?: string;
}): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You are a strict LinkedIn networking filter.",
        "Decide whether this person is a high-signal, valuable connection (founder, senior engineer, product/AI builder, executive, investor, or decision-maker).",
        "STRICT EXCLUSIONS — reply NO if ANY of these apply:",
        "- Located in or affiliated primarily with Pakistan, Bangladesh, or India.",
        "- Student, fresher, intern, job-seeker, or generic 'aspiring' / 'enthusiast' profile.",
        "- Spammy, agency cold-pitcher, or irrelevant to the niche.",
        "Reply ONLY with YES or NO.",
        "",
        params.knowledgeContext || "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      role: "user",
      content: `Niche: ${params.nicheName}\nName: ${params.targetName}\nHeadline: ${params.targetHeadline}\nCard:\n${params.cardText.slice(0, 500)}`,
    },
  ];
}

export function buildReplyMessages(params: {
  senderName: string;
  incomingText: string;
  context: string;
  voiceTone: string;
  learningGuidance: string;
  knowledgeContext?: string;
}): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You draft concise, natural LinkedIn replies to comments or messages.",
        `Voice & tone: ${params.voiceTone}`,
        "Rules:",
        "- Keep it warm, direct, and under 3 sentences.",
        HUMAN_WRITING_RULES,
        "- Output ONLY the reply text.",
        "",
        params.knowledgeContext || "",
        "",
        params.learningGuidance,
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      role: "user",
      content: `Context: ${params.context}\nFrom: ${params.senderName}\nMessage/Comment:\n${params.incomingText.slice(0, 1000)}`,
    },
  ];
}

export function buildConnectionNoteMessages(params: {
  targetName: string;
  targetHeadline: string;
  nicheName: string;
  voiceTone: string;
  knowledgeContext?: string;
}): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "Write a personalized LinkedIn connection request note.",
        `Voice & tone: ${params.voiceTone}`,
        "Rules:",
        "- STRICTLY under 260 characters.",
        "- Mention the shared niche or their work naturally. No sales pitch.",
        HUMAN_WRITING_RULES,
        "- Output ONLY the note text.",
        "",
        params.knowledgeContext || "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      role: "user",
      content: `Target: ${params.targetName}\nHeadline: ${params.targetHeadline}\nShared niche: ${params.nicheName}`,
    },
  ];
}
