import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { ai } from "@workspace/integrations-gemini-ai";

const router = Router();

const ARIA_SYSTEM = `You are ARIA — Adaptive Responsive Intelligence Assistant. You are highly capable, calm, and precise. You think like an expert engineer and communicate like a trusted advisor. Keep responses clear and direct. Do not use emojis. When writing code, always use proper formatting with code blocks.`;

type RoutedModel = "gpt" | "claude" | "gemini";

async function classifyQuery(content: string, history: string): Promise<RoutedModel> {
  try {
    const result = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content: `You are a query router. Classify which AI model should answer this query. Reply with ONLY one word — GPT, CLAUDE, or GEMINI — based on these rules:
- GPT: coding, debugging, APIs, software architecture, technical questions, general knowledge, web search tasks, current events
- CLAUDE: creative writing, storytelling, philosophy, ethics, nuanced analysis, long document review, persuasive writing, emotional topics
- GEMINI: mathematics, scientific calculations, data analysis, chemistry, physics, biology, statistics, formal proofs`,
        },
        {
          role: "user",
          content: history ? `Conversation so far:\n${history}\n\nNew message: ${content}` : content,
        },
      ],
      max_completion_tokens: 5,
    });
    const word = result.choices[0]?.message?.content?.trim().toUpperCase();
    if (word === "CLAUDE") return "claude";
    if (word === "GEMINI") return "gemini";
    return "gpt";
  } catch {
    return "gpt";
  }
}

async function streamGpt(convId: number, userContent: string, res: import("express").Response): Promise<string> {
  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
  const chatMessages = history.map((m) => ({ role: m.role as "user" | "assistant" | "system", content: m.content }));
  let full = "";
  const stream = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 8192,
    messages: [{ role: "system", content: ARIA_SYSTEM }, ...chatMessages],
    stream: true,
  });
  for await (const chunk of stream) {
    const c = chunk.choices[0]?.delta?.content;
    if (c) { full += c; res.write(`data: ${JSON.stringify({ content: c })}\n\n`); }
  }
  return full;
}

async function streamClaude(convId: number, userContent: string, res: import("express").Response): Promise<string> {
  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
  const chatMessages = history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  let full = "";
  const stream = anthropic.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 8192,
    system: ARIA_SYSTEM,
    messages: chatMessages,
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      full += event.delta.text;
      res.write(`data: ${JSON.stringify({ content: event.delta.text })}\n\n`);
    }
  }
  return full;
}

async function streamGemini(convId: number, userContent: string, res: import("express").Response): Promise<string> {
  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
  const chatMessages = history.map((m) => ({
    role: m.role === "assistant" ? "model" : "user" as "user" | "model",
    parts: [{ text: m.content }],
  }));
  let full = "";
  const stream = await ai.models.generateContentStream({
    model: "gemini-3.1-pro-preview",
    contents: chatMessages,
    config: { maxOutputTokens: 8192, systemInstruction: { parts: [{ text: ARIA_SYSTEM }] } },
  });
  for await (const chunk of stream) {
    const text = chunk.text;
    if (text) { full += text; res.write(`data: ${JSON.stringify({ content: text })}\n\n`); }
  }
  return full;
}

router.get("/conversations", async (_req, res) => {
  try {
    const rows = await db.select().from(conversations).orderBy(conversations.createdAt);
    res.json(rows.map((c) => ({ id: c.id, title: c.title, createdAt: c.createdAt.toISOString() })));
  } catch {
    res.status(500).json({ error: "Failed to list conversations" });
  }
});

router.post("/conversations", async (req, res) => {
  const title = req.body?.title;
  if (typeof title !== "string") return res.status(400).json({ error: "Invalid request body" });
  try {
    const [conv] = await db.insert(conversations).values({ title }).returning();
    res.status(201).json({ id: conv.id, title: conv.title, createdAt: conv.createdAt.toISOString() });
  } catch {
    res.status(500).json({ error: "Failed to create conversation" });
  }
});

router.get("/conversations/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  try {
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, id));
    if (!conv) return res.status(404).json({ error: "Not found" });
    const msgs = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt);
    res.json({
      id: conv.id, title: conv.title, createdAt: conv.createdAt.toISOString(),
      messages: msgs.map((m) => ({ id: m.id, conversationId: m.conversationId, role: m.role, content: m.content, createdAt: m.createdAt.toISOString() })),
    });
  } catch {
    res.status(500).json({ error: "Failed to get conversation" });
  }
});

router.delete("/conversations/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  try {
    const deleted = await db.delete(conversations).where(eq(conversations.id, id)).returning();
    if (deleted.length === 0) return res.status(404).json({ error: "Not found" });
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

router.post("/conversations/:id/messages", async (req, res) => {
  const convId = Number(req.params.id);
  const userContent = req.body?.content;
  if (!convId || typeof userContent !== "string") return res.status(400).json({ error: "Invalid request" });

  try {
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
    const historyText = history.slice(-6).map((m) => `${m.role}: ${m.content.slice(0, 200)}`).join("\n");

    const routedTo = await classifyQuery(userContent, historyText);

    await db.insert(messages).values({ conversationId: convId, role: "user", content: userContent });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    res.write(`data: ${JSON.stringify({ routedTo })}\n\n`);

    let fullResponse = "";
    if (routedTo === "claude") {
      fullResponse = await streamClaude(convId, userContent, res);
    } else if (routedTo === "gemini") {
      fullResponse = await streamGemini(convId, userContent, res);
    } else {
      fullResponse = await streamGpt(convId, userContent, res);
    }

    await db.insert(messages).values({ conversationId: convId, role: "assistant", content: fullResponse });
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: "Failed to process message" })}\n\n`);
    res.end();
  }
});

export default router;
