import { Router } from "express";
import { textToSpeech } from "@workspace/integrations-openai-ai-server/audio";

const router = Router();

router.get("/", async (req, res) => {
  const text = req.query["text"];
  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "text query param required" });
  }
  try {
    const mp3Buffer = await textToSpeech(text.slice(0, 4096), "alloy", "mp3");
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", mp3Buffer.length);
    res.setHeader("Cache-Control", "no-cache");
    res.send(mp3Buffer);
  } catch {
    res.status(500).json({ error: "TTS failed" });
  }
});

export default router;
