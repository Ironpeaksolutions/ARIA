import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { WebSearchBody } from "@workspace/api-zod";

const router = Router();

router.post("/web", async (req, res) => {
  const parsed = WebSearchBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request body" });

  const { query } = parsed.data;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 8192,
      messages: [
        {
          role: "system",
          content: "You are a web search assistant. When given a query, search the web and provide a concise, accurate answer with relevant sources. Format your response as JSON with fields: answer (string), sources (array of {title, url}).",
        },
        { role: "user", content: query },
      ],
      tools: [{ type: "web_search_preview" as "web_search_preview" }],
      tool_choice: "auto",
    });

    const content = response.choices[0]?.message?.content ?? "";

    let answer = content;
    let sources: Array<{ title: string; url: string }> = [];

    try {
      const parsed = JSON.parse(content);
      answer = parsed.answer ?? content;
      sources = parsed.sources ?? [];
    } catch {
      answer = content;
    }

    res.json({ answer, sources });
  } catch (err) {
    res.status(500).json({ error: "Search failed" });
  }
});

export default router;
