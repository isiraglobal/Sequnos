import OpenAI from "openai";
import { getNimApiKey } from "../config";
import { getDb, getSettings } from "../db";

export const NVIDIA_NIM_BASE_URL = "https://integrate.api.nvidia.com/v1";

export const RECOMMENDED_NIM_MODELS = [
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "mistralai/mistral-large-4-1t-a52b",
  "google/gemma-3-12b-it",
];

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function createNimClient(apiKey: string = getNimApiKey()): OpenAI {
  if (!apiKey) {
    throw new Error(
      "NVIDIA_API_KEY is not set. Add your key from build.nvidia.com to .env.local."
    );
  }
  return new OpenAI({
    apiKey,
    baseURL: NVIDIA_NIM_BASE_URL,
  });
}

export function sanitizeAiOutput(text: string): string {
  return text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+--\s+/g, ", ")
    .replace(/--/g, "-")
    .replace(/\s+,/g, ",")
    .trim();
}

export async function generateWithNim(
  messages: ChatMessage[],
  options?: {
    model?: string;
    temperature?: number;
    maxTokens?: number;
    client?: OpenAI;
  }
): Promise<string> {
  const settings = getSettings(getDb());
  const model = options?.model || settings.nimModel;
  const client = options?.client ?? createNimClient();

  const extraBody = model.includes("nemotron")
    ? { chat_template_kwargs: { enable_thinking: false } }
    : {};

  const completion = await client.chat.completions.create({
    model,
    messages,
    temperature: options?.temperature ?? 0.65,
    max_tokens: options?.maxTokens ?? 700,
    ...extraBody,
  } as OpenAI.ChatCompletionCreateParamsNonStreaming);

  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) {
    throw new Error(`NVIDIA NIM model (${model}) returned an empty response.`);
  }
  return sanitizeAiOutput(text);
}
