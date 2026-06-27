import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import {
  voiceChatStream,
  ensureCompatibleFormat,
  speechToText,
} from "@workspace/integrations-openai-ai-server/audio";
import {
  SendOpenaiVoiceMessageParams,
  SendOpenaiVoiceMessageBody,
} from "@workspace/api-zod";
import { requireAuth } from "../../middlewares/requireAuth";

const router = Router();

router.post("/conversations/:id/voice-messages", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const paramParsed = SendOpenaiVoiceMessageParams.safeParse({ id: Number(req.params.id) });
  if (!paramParsed.success) return res.status(400).json({ error: "Invalid id" });
  const bodyParsed = SendOpenaiVoiceMessageBody.safeParse(req.body);
  if (!bodyParsed.success) return res.status(400).json({ error: "Invalid request body" });

  const convId = paramParsed.data.id;
  const audioBase64 = bodyParsed.data.audio;

  try {
    const [conv] = await db.select().from(conversations).where(and(eq(conversations.id, convId), eq(conversations.userId, userId)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const audioBuffer = Buffer.from(audioBase64, "base64");
    const { buffer, format } = await ensureCompatibleFormat(audioBuffer);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    // Transcribe the user's speech first so the UI can show what they said.
    // voiceChatStream (gpt-audio) only returns the assistant's transcript/audio,
    // so the user transcript must be produced separately.
    let userTranscript = "";
    try {
      userTranscript = (await speechToText(buffer, format)).trim();
    } catch {
      // Non-fatal: fall back to a placeholder if transcription fails.
    }
    if (userTranscript) {
      res.write(`data: ${JSON.stringify({ type: "user_transcript", data: userTranscript })}\n\n`);
    }

    const stream = await voiceChatStream(buffer, "alloy", format);

    let assistantTranscript = "";

    for await (const event of stream) {
      if (event.type === "transcript") assistantTranscript += event.data;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    await db.insert(messages).values([
      { conversationId: convId, role: "user", content: userTranscript || "(voice message)" },
      { conversationId: convId, role: "assistant", content: assistantTranscript || "(voice response)" },
    ]);

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch {
    if (!res.writableEnded) {
      if (!res.headersSent) res.setHeader("Content-Type", "text/event-stream");
      res.write(`data: ${JSON.stringify({ type: "error", error: "Failed to process voice message" })}\n\n`);
      res.end();
    }
  }
});

export default router;
