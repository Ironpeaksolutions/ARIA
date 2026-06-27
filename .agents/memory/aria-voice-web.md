---
name: ARIA web voice gotchas
description: Non-obvious constraints behind web push-to-talk transcription, audio playback, and TS lib rebuilds
---

# Web voice: talk-to-text + ARIA speaking

## voiceChatStream never yields the user's transcript
`voiceChatStream` (gpt-audio, in `lib/integrations-openai-ai-server`) only yields `transcript` (assistant) and `audio` events — **never** a `user_transcript`. To capture what the user said, transcribe the uploaded audio buffer separately with `speechToText(buffer, format)` and emit your own `{type:"user_transcript"}` SSE event before streaming the assistant reply.
**Why:** earlier code waited for a non-existent `user_transcript` event, so user speech was persisted as the placeholder "(voice message)" and never displayed.
**How to apply:** in the voice route, transcribe → emit user_transcript → persist real text → then run voiceChatStream.

## Web audio must be unlocked inside the trusted user gesture
The playback `AudioContext` must be created/resumed **synchronously inside the pointerdown gesture**, not deferred behind awaits in `streamVoiceResponse`. `useVoiceStream` exposes `prepareAudio()` for this; call it in `handlePointerDown` (push-to-talk press).
**Why:** an AudioContext created several awaits past the gesture starts "suspended" under browser autoplay policy → ARIA produces no sound. `resume()` outside a gesture can reject silently.
**How to apply:** any new audio-playback trigger must call the unlock path from within the originating user action.

## Editing a lib's public type requires rebuilding its declarations
`lib/*` packages are TS composite projects with `emitDeclarationOnly` → `dist/*.d.ts`. Apps (e.g. `artifacts/aria`) reference them via TS project references and read those **dist declarations**, while Vite/tsx run the `src` directly. So runtime picks up `src` changes immediately, but `tsc --noEmit` in the app sees STALE types until you rebuild.
**Why:** after adding `prepareAudio` to a hook, aria typecheck failed ("Property does not exist") even though the lib itself typechecked clean.
**How to apply:** after changing a lib's exported signature, run `npx tsc -b lib/<pkg>/tsconfig.json` before typechecking dependent apps.
