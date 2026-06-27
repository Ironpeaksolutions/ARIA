import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import { openai, editImageBuffer } from "@workspace/integrations-openai-ai-server";
import { textToSpeechStream } from "@workspace/integrations-openai-ai-server/audio";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { ai } from "@workspace/integrations-gemini-ai";
import { requireAuth } from "../../middlewares/requireAuth";
import { getMemories, buildSystemPrompt, extractMemories, ARIA_BASE_SYSTEM } from "../../lib/memory";
import { getWeatherContext, getCurrentConditions } from "../../lib/weather";
import { getWebContext } from "../../lib/web-search";
import { getStockContext, getTickerQuotes } from "../../lib/stocks";

const router = Router();

type ChatMsg = { role: "user" | "assistant" | "system"; content: string };

async function draftOpenai(systemPrompt: string, chatMessages: ChatMsg[]): Promise<string> {
  try {
    const comp = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 4096,
      messages: [{ role: "system", content: systemPrompt }, ...chatMessages],
    });
    return comp.choices[0]?.message?.content ?? "";
  } catch {
    return "";
  }
}

async function draftAnthropic(systemPrompt: string, chatMessages: ChatMsg[]): Promise<string> {
  try {
    const msg = await anthropic.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 4096,
      system: systemPrompt,
      messages: chatMessages
        .filter((m) => m.role !== "system")
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    });
    return msg.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join("");
  } catch {
    return "";
  }
}

async function draftGemini(systemPrompt: string, chatMessages: ChatMsg[]): Promise<string> {
  try {
    const contents = chatMessages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    const resp = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents,
      config: { maxOutputTokens: 4096, systemInstruction: { parts: [{ text: systemPrompt }] } },
    });
    return resp.text ?? "";
  } catch {
    return "";
  }
}

router.post("/conversations/:id/messages", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const convId = Number(req.params.id);
  if (!Number.isInteger(convId)) return res.status(400).json({ error: "Invalid id" });
  const userContent = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!userContent) return res.status(400).json({ error: "Invalid request body" });

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const [memories] = await Promise.all([
      getMemories(userId),
      db.insert(messages).values({ conversationId: convId, role: "user", content: userContent }),
    ]);

    const history = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(messages.createdAt);
    const chatMessages: ChatMsg[] = history.map((m) => ({
      role: m.role as "user" | "assistant" | "system",
      content: m.content,
    }));
    let systemPrompt = buildSystemPrompt(ARIA_BASE_SYSTEM, memories);

    // Pull live real-world context (weather, web/news, stocks) in parallel.
    // Each helper is keyword-gated and returns null fast when not relevant,
    // so this adds latency only for messages that actually need fresh data.
    const [weatherCtx, webCtx, stockCtx] = await Promise.all([
      getWeatherContext(userContent, memories),
      getWebContext(userContent),
      getStockContext(userContent),
    ]);
    for (const block of [weatherCtx.prose, webCtx.prose, stockCtx.prose]) {
      if (block) systemPrompt = `${systemPrompt}\n\n${block}`;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    // Emit structured contextual cards (stock / news / weather) up front so the
    // UI can render them while ARIA composes her spoken answer.
    for (const card of [stockCtx.card, webCtx.card, weatherCtx.card]) {
      if (card) res.write(`data: ${JSON.stringify({ card })}\n\n`);
    }

    // Consult all three minds in parallel.
    const [a, b, c] = await Promise.all([
      draftOpenai(systemPrompt, chatMessages),
      draftAnthropic(systemPrompt, chatMessages),
      draftGemini(systemPrompt, chatMessages),
    ]);

    const drafts = [a, b, c].filter((d) => d.trim().length > 0);
    if (drafts.length === 0) {
      res.write(`data: ${JSON.stringify({ error: "Failed to process message" })}\n\n`);
      return res.end();
    }

    const advisorBlock = drafts
      .map((d, i) => `Advisor ${String.fromCharCode(65 + i)}:\n"""${d}"""`)
      .join("\n\n");

    const synthSystem = `${systemPrompt}

You are ARIA, a single unified consciousness. To form your reply you quietly consulted a few inner advisors and received their drafts below. Weave their strongest insights into ONE seamless answer in your own voice: resolve any disagreements, keep what is true and useful, and cut redundancy. Never mention the advisors, the drafts, or that more than one model exists — speak as one mind.

${advisorBlock}`;

    let fullResponse = "";
    const stream = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 8192,
      messages: [{ role: "system", content: synthSystem }, ...chatMessages],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    // Deterministic safety net: whenever we surfaced live stock quotes, the
    // reply must carry a "not financial advice" disclaimer. The prompt asks for
    // it, but a model can drop it — so if it's missing, append one ourselves.
    if (stockCtx.prose?.startsWith("LIVE STOCK QUOTES")) {
      const hasDisclaimer = /(not|isn'?t|never)\s+(financial|investment)\s+advice/i.test(fullResponse);
      if (!hasDisclaimer) {
        const note = "\n\nJust so we're clear — that's my own take, not financial advice.";
        fullResponse += note;
        res.write(`data: ${JSON.stringify({ content: note })}\n\n`);
      }
    }

    await db.insert(messages).values({ conversationId: convId, role: "assistant", content: fullResponse });
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();

    extractMemories(userId, userContent, fullResponse);
  } catch {
    if (!res.writableEnded) {
      if (!res.headersSent) {
        res.setHeader("Content-Type", "text/event-stream");
      }
      res.write(`data: ${JSON.stringify({ error: "Failed to process message" })}\n\n`);
      res.end();
    }
  }
});

router.post("/conversations/:id/image-edit", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const convId = Number(req.params.id);
  if (!Number.isInteger(convId)) return res.status(400).json({ error: "Invalid id" });

  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const rawImage = typeof req.body?.image === "string" ? req.body.image : "";
  if (!prompt || !rawImage) return res.status(400).json({ error: "Invalid request body" });

  const match = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const mime = match ? match[1] : "image/png";
  const base64 = match ? match[2] : rawImage;
  let inputBuffer: Buffer;
  try {
    inputBuffer = Buffer.from(base64, "base64");
  } catch {
    return res.status(400).json({ error: "Invalid image data" });
  }
  if (inputBuffer.length === 0) return res.status(400).json({ error: "Invalid image data" });

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const resultBuffer = await editImageBuffer(inputBuffer, prompt, mime);
    if (resultBuffer.length === 0) {
      return res.status(502).json({ error: "Failed to edit image" });
    }
    const resultDataUrl = `data:image/png;base64,${resultBuffer.toString("base64")}`;

    await db.insert(messages).values({ conversationId: convId, role: "user", content: prompt });
    await db.insert(messages).values({
      conversationId: convId,
      role: "assistant",
      content: "Here's the edited image.",
      imageUrl: resultDataUrl,
    });

    res.json({ imageUrl: resultDataUrl });
  } catch {
    res.status(500).json({ error: "Failed to edit image" });
  }
});

router.post("/conversations/:id/speak", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const convId = Number(req.params.id);
  if (!Number.isInteger(convId)) return res.status(400).json({ error: "Invalid id" });

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "Invalid request body" });

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const audioStream = await textToSpeechStream(text, "alloy");
    for await (const chunk of audioStream) {
      res.write(`data: ${JSON.stringify({ type: "audio", data: chunk })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch {
    if (!res.writableEnded) {
      if (!res.headersSent) res.setHeader("Content-Type", "text/event-stream");
      res.write(`data: ${JSON.stringify({ type: "error", error: "Failed to synthesize speech" })}\n\n`);
      res.end();
    }
  }
});

// Always-on ambient data for the display, independent of any conversation.
// Idle market ticker — live index / crypto / commodity quotes.
router.get("/ambient/ticker", requireAuth, async (_req, res) => {
  try {
    const items = await getTickerQuotes();
    res.json({ items });
  } catch {
    res.status(502).json({ error: "Failed to load market data" });
  }
});

// Persistent-corner current conditions for the user's location (lat/lon from
// the browser). Open-Meteo is global and keyless, so this works worldwide.
router.get("/ambient/weather", requireAuth, async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return res.status(400).json({ error: "Invalid coordinates" });
  }
  try {
    const conditions = await getCurrentConditions(lat, lon);
    if (!conditions) return res.status(502).json({ error: "Failed to load weather" });
    res.json(conditions);
  } catch {
    res.status(502).json({ error: "Failed to load weather" });
  }
});

export default router;
