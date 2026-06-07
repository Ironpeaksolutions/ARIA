import { db } from "@workspace/db";
import { userMemories } from "@workspace/db";
import { eq } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";

export async function getMemories(userId: string): Promise<string[]> {
  try {
    const rows = await db.select().from(userMemories).where(eq(userMemories.userId, userId)).orderBy(userMemories.createdAt);
    return rows.map((r) => r.content);
  } catch {
    return [];
  }
}

export function buildMemoryBlock(memories: string[]): string {
  if (memories.length === 0) return "";
  return `\n\nWhat you remember about this user:\n${memories.map((m) => `- ${m}`).join("\n")}`;
}

export function buildSystemPrompt(base: string, memories: string[]): string {
  return base + buildMemoryBlock(memories);
}

export async function extractMemories(userId: string, userMessage: string, assistantMessage: string): Promise<void> {
  try {
    const existing = await getMemories(userId);
    const existingText = existing.length > 0 ? `Already known:\n${existing.map((m) => `- ${m}`).join("\n")}\n\n` : "";

    const result = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      max_completion_tokens: 300,
      messages: [
        {
          role: "system",
          content: `You extract memorable personal facts about a user from a single conversation turn. Only extract facts that are clearly stated or strongly implied — things like their name, occupation, location, preferences, goals, relationships, habits, or personal details they've shared. Do not extract opinions, questions, or temporary states.

${existingText}Return ONLY a JSON array of short fact strings (max 10 words each). If nothing new is worth remembering, return an empty array [].

Examples of good memories:
- "Their name is Alex"
- "They work as a software engineer"
- "They have a dog named Max"
- "They prefer dark roast coffee"
- "They're learning Spanish"
- "They live in London"

Return only valid JSON, nothing else.`,
        },
        {
          role: "user",
          content: `User said: "${userMessage}"\n\nAssistant replied: "${assistantMessage.slice(0, 500)}"`,
        },
      ],
    });

    const raw = result.choices[0]?.message?.content?.trim() ?? "[]";
    let facts: string[] = [];
    try {
      facts = JSON.parse(raw);
      if (!Array.isArray(facts)) facts = [];
    } catch {
      facts = [];
    }

    for (const fact of facts.slice(0, 5)) {
      if (typeof fact === "string" && fact.trim().length > 0) {
        await db.insert(userMemories).values({ userId, content: fact.trim() });
      }
    }
  } catch {
    // Memory extraction is best-effort — never block the main flow
  }
}
