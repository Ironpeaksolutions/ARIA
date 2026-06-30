---
name: ARIA synthetic intelligence layer
description: How ARIA's mood, ambient "thinking" traces, and proactive insights work end-to-end, plus the honesty rules that constrain them.
---

The ARIA chat stream (`/api/aria/conversations/:id/messages`) is an SSE feed whose JSON `data:` frames carry several event kinds. The frontend (`home.tsx` send loop) discriminates on the key present:
- `{thought: string}` — an ambient-awareness trace mirroring a REAL pipeline stage (gathering, recalling memories, pulling market data, checking forecast, web search, consulting inner council, forming answer). Headers are opened EARLY (before context gathering) so these can stream.
- `{thought: ""}` (empty) — sentinel emitted at the first synthesis token meaning "answer is starting"; frontend clears the thinking layer on it.
- `{mood: string}` — one of a fixed set (calm/focused/curious/playful/concerned/excited). Drives the orb accent.
- `{card}`, `{content}`, `{done}`, `{error}` — as before.

**Why thoughts must stay honest:** each `thought` corresponds to actual work happening (a gated helper that ran, the advisor fan-out, etc.). Never emit invented reasoning — that's the whole point vs. a fake "thinking…" animation.

**Mood → orb color:** `MOOD_ACCENT` in `home.tsx` maps each mood to an `"r, g, b"` triple, set as the `--aria-accent` CSS custom property on the orb wrapper. `aria-display.css` orb glow/rings use `rgba(var(--aria-accent, 34,211,238), …)` with a cyan fallback. `classifyMood` (lib/memory.ts) runs on gpt-5-mini in parallel with context gathering (no added latency) and falls back to "calm" on any failure.

**Proactive insights:** `lib/insights.ts` `getProactiveInsights(lat?,lon?)` scans the SAME live ticker + Open-Meteo current-conditions the display already uses, and only emits an insight when a REAL threshold is crossed (index move ≥1.5%, crypto ≥4%, precip/snow/thunder codes, temp ≥95°F or ≤20°F). Capped at 3, severest first. Endpoint `GET /api/aria/ambient/insights` is auth-gated. NEVER fabricate a headline — return nothing when nothing is moving.

**Staleness rule (bug fixed once):** the idle poller in `home.tsx` MUST call `setInsight(null)` when the backend returns no eligible insight, otherwise a normalized/expired alert lingers on screen forever. The poll only runs while `ariaState === "idle"`; dismissed ids are tracked in a `useRef<Set>` so they don't reappear within the session.

**Disclaimer net still applies:** whenever `stockCtx.prose` starts with "LIVE STOCK QUOTES", the route deterministically appends a "not financial advice" line if the model omitted it. Do not remove this when touching the stream loop.
