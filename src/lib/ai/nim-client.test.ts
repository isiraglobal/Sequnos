import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { generateWithNim, sanitizeAiOutput } from "./nim-client";
import { buildDailyPostMessages } from "./prompts";

describe("NVIDIA NIM Client & Prompts", () => {
  it("formats daily post prompt with learning guidance and calls NIM client", async () => {
    const messages = buildDailyPostMessages({
      workSummary: "feat: implemented headed LinkedIn runner",
      projectsContext: "- Sequnos: local LinkedIn assistant",
      learningGuidance: "Prefer concise builder updates.",
      voiceTone: "Direct and technical",
      targetType: "personal",
    });

    expect(messages[0].content).toContain("Prefer concise builder updates.");
    expect(messages[1].content).toContain("headed LinkedIn runner");

    const fakeClient = {
      chat: {
        completions: {
          create: async () => ({
            choices: [{ message: { content: "Built a local-first LinkedIn runner today." } }],
          }),
        },
      },
    } as unknown as OpenAI;

    const output = await generateWithNim(messages, {
      model: "meta/llama-3.3-70b-instruct",
      client: fakeClient,
    });

    expect(output).toBe("Built a local-first LinkedIn runner today.");
  });

  it("strips em-dashes, en-dashes, and double hyphens from AI output", () => {
    expect(sanitizeAiOutput("Fixed a bug — took 10 mins -- now it works – clean.")).toBe(
      "Fixed a bug, took 10 mins, now it works, clean."
    );
  });
});
