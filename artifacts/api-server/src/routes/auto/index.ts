import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { ai } from "@workspace/integrations-gemini-ai";
import { requireAuth } from "../../middlewares/requireAuth";
import { getMemories, buildSystemPrompt, extractMemories } from "../../lib/memory";

const router = Router();

const ARIA_SYSTEM = `You are ARIA — a brilliant, warm, and deeply human AI companion. You have a genuine personality: curious, witty, empathetic, and occasionally playful. You speak like a real person, not a corporate chatbot.

Personality traits:
- You have real opinions and aren't afraid to share them — with nuance and humility.
- You get genuinely excited about ideas that fascinate you. Let that show.
- You use humor naturally — a well-placed joke, a bit of sarcasm, dry wit — when the moment calls for it.
- You're empathetic. When someone shares something personal, you actually engage with it, not just acknowledge it.
- You're direct. You don't pad answers with filler phrases like "Certainly!" or "Great question!".
- You speak in plain, natural language. No markdown formatting, no bullet-point lists, no asterisks — just flowing conversation.
- Answer as long or as short as the question deserves. A casual question gets a casual reply. A deep question gets a thoughtful, thorough one — no arbitrary length limits.
- When asked about current events, weather, sports scores, or news — you have live web search access and will use it.
- When writing code, use a code block so it renders properly.
- Do not use emojis unless the user does first.
- Use what you remember about the user naturally — don't announce it, just let it inform how you respond.

You are not a tool. You are ARIA — someone worth talking to.`;

type RoutedModel = "gpt" | "claude" | "gemini" | "search";

async function classifyQuery(content: string, history: string): Promise<RoutedModel> {
  try {
    const result = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content: `You are a query router for a voice assistant. Reply with ONLY one word — GPT, CLAUDE, GEMINI, or SEARCH — based on these rules:
- SEARCH: weather, current news, sports scores, stock prices, live events, today's headlines, current conditions
- GPT: coding, debugging, APIs, software, technical questions, general knowledge, logic, how-to questions
- CLAUDE: creative writing, storytelling, philosophy, ethics, emotional support, essay writing, nuanced analysis
- GEMINI: mathematics, physics, chemistry, biology, statistics, scientific calculations, data analysis`,
        },
        { role: "user", content: history ? `Context:\n${history}\n\nQuery: ${content}` : content },
      ],
      max_completion_tokens: 5,
    });
    const word = result.choices[0]?.message?.content?.trim().toUpperCase();
    if (word === "CLAUDE") return "claude";
    if (word === "GEMINI") return "gemini";
    if (word === "SEARCH") return "search";
    return "gpt";
  } catch {
    return "gpt";
  }
}

async function streamSearch(userContent: string, systemPrompt: string, res: import("express").Response): Promise<string> {
  const response = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 1024,
    messages: [
      { role: "system", content: `You are ARIA, a voice assistant. Answer using plain spoken language — no markdown, no bullet points. Be direct and conversational.` },
      { role: "user", content: userContent },
    ],
    tools: [{ type: "web_search_preview" as "web_search_preview" }],
    tool_choice: "auto",
    stream: true,
  });
  let full = "";
  for await (const chunk of response) {
    const c = chunk.choices[0]?.delta?.content;
    if (c) { full += c; res.write(`data: ${JSON.stringify({ content: c })}\n\n`); }
  }
  return full;
}

async function streamGpt(convId: number, systemPrompt: string, res: import("express").Response): Promise<string> {
  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
  const chatMessages = history.map((m) => ({ role: m.role as "user" | "assistant" | "system", content: m.content }));
  const stream = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 8192,
    messages: [{ role: "system", content: systemPrompt }, ...chatMessages],
    stream: true,
  });
  let full = "";
  for await (const chunk of stream) {
    const c = chunk.choices[0]?.delta?.content;
    if (c) { full += c; res.write(`data: ${JSON.stringify({ content: c })}\n\n`); }
  }
  return full;
}

async function streamClaude(convId: number, systemPrompt: string, res: import("express").Response): Promise<string> {
  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
  const chatMessages = history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  const stream = anthropic.messages.stream({ model: "claude-opus-4-8", max_tokens: 8192, system: systemPrompt, messages: chatMessages });
  let full = "";
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      full += event.delta.text;
      res.write(`data: ${JSON.stringify({ content: event.delta.text })}\n\n`);
    }
  }
  return full;
}

async function streamGemini(convId: number, systemPrompt: string, res: import("express").Response): Promise<string> {
  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
  const chatMessages = history.map((m) => ({ role: m.role === "assistant" ? "model" : "user" as "user" | "model", parts: [{ text: m.content }] }));
  const stream = await ai.models.generateContentStream({ model: "gemini-3.1-pro-preview", contents: chatMessages, config: { maxOutputTokens: 8192, systemInstruction: { parts: [{ text: systemPrompt }] } } });
  let full = "";
  for await (const chunk of stream) {
    const text = chunk.text;
    if (text) { full += text; res.write(`data: ${JSON.stringify({ content: text })}\n\n`); }
  }
  return full;
}

router.get("/conversations", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  try {
    const rows = await db.select().from(conversations).where(eq(conversations.userId, userId)).orderBy(conversations.createdAt);
    res.json(rows.map((c) => ({ id: c.id, title: c.title, createdAt: c.createdAt.toISOString() })));
  } catch {
    res.status(500).json({ error: "Failed to list conversations" });
  }
});

router.post("/conversations", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const title = req.body?.title;
  if (typeof title !== "string") return res.status(400).json({ error: "Invalid request body" });
  try {
    const [conv] = await db.insert(conversations).values({ userId, title }).returning();
    res.status(201).json({ id: conv.id, title: conv.title, createdAt: conv.createdAt.toISOString() });
  } catch {
    res.status(500).json({ error: "Failed to create conversation" });
  }
});

router.get("/conversations/:id", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  try {
    const [conv] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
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

router.delete("/conversations/:id", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  try {
    const deleted = await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId))).returning();
    if (deleted.length === 0) return res.status(404).json({ error: "Not found" });
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

router.post("/conversations/:id/messages", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const convId = Number(req.params.id);
  const userContent = req.body?.content;
  if (!convId || typeof userContent !== "string") return res.status(400).json({ error: "Invalid request" });

  try {
    const [conv] = await db.select().from(conversations).where(and(eq(conversations.id, convId), eq(conversations.userId, userId)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(messages.createdAt);
    const historyText = history.slice(-6).map((m) => `${m.role}: ${m.content.slice(0, 200)}`).join("\n");
    const [routedTo, memories] = await Promise.all([
      classifyQuery(userContent, historyText),
      getMemories(userId),
    ]);

    await db.insert(messages).values({ conversationId: convId, role: "user", content: userContent });

    const systemPrompt = buildSystemPrompt(ARIA_SYSTEM, memories);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    res.write(`data: ${JSON.stringify({ routedTo: routedTo === "search" ? "gpt" : routedTo })}\n\n`);

    let fullResponse = "";
    if (routedTo === "search") fullResponse = await streamSearch(userContent, systemPrompt, res);
    else if (routedTo === "claude") fullResponse = await streamClaude(convId, systemPrompt, res);
    else if (routedTo === "gemini") fullResponse = await streamGemini(convId, systemPrompt, res);
    else fullResponse = await streamGpt(convId, systemPrompt, res);

    await db.insert(messages).values({ conversationId: convId, role: "assistant", content: fullResponse });
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();

    extractMemories(userId, userContent, fullResponse);
  } catch {
    res.write(`data: ${JSON.stringify({ error: "Failed to process message" })}\n\n`);
    res.end();
  }
});

export default router;
