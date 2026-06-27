---
name: ARIA "one mind" synthesis architecture
description: How ARIA presents all 3 LLMs as a single unified voice; what is shared vs presentational
---

ARIA answers as ONE personality, but is powered by all three providers (OpenAI gpt-5.4, Anthropic claude-opus-4-8, Gemini gemini-3.1-pro-preview). There is intentionally NO model picker in the UI.

**Council-synthesis pattern** (text chat): the `/api/aria/conversations/:id/messages` route consults all 3 models in parallel as non-streaming "drafts" (each wrapped in try/catch → `""` on failure, so `Promise.all` never rejects on a single provider outage), then runs a 4th OpenAI synthesis pass that streams ONE merged answer in ARIA's voice. The synthesis system prompt injects surviving drafts as "Advisor A/B/C" and instructs ARIA never to reveal the advisors. If all 3 drafts are empty, emit an SSE error.

**Why:** user wanted to keep all 3 AIs but have them "respond as one mind" — the model is an implementation detail, not a user choice.

**How to apply / key facts:**
- Conversations + messages live in SHARED tables (`conversations`, `messages`), not per-provider. So the per-provider conversation list endpoints (`/openai`, `/anthropic`, `/gemini`) all return the same rows. The web frontend reuses the OpenAI conversation CRUD hooks purely as the shared store; the provider in the path is presentational.
- All providers already share `ARIA_BASE_SYSTEM` + `buildSystemPrompt` from `lib/memory.ts`. Reuse those for any new chat surface to keep one personality.
- SSE shape across all chat routes: `data: {"content":"..."}` per chunk, `data: {"done":true}` at end. Match it for any new streaming endpoint or the web SSE reader breaks.
- Voice (`/api/openai/.../voice-messages`) stays OpenAI-only on purpose — realtime audio ensembling is impractical. Voice still = ARIA, one voice.
- The Orb component is a single cyan palette; it keeps an optional ignored `model?` prop only for back-compat of callers.
