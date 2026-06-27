---
name: ARIA wake word ("Hey ARIA")
description: Browser Web Speech API hands-free activation in the aria web app — feedback-loop and error-loop pitfalls.
---

# ARIA "Hey ARIA" wake word (web only)

Hands-free activation lives in `artifacts/aria/src/lib/use-wake-word.ts` (hook) wired in `src/pages/home.tsx`. Uses the browser `SpeechRecognition`/`webkitSpeechRecognition` API — free, no API key, Chromium/desktop-Safari only (gate UI on the hook's `supported`). Not available in Expo/React Native, so mobile would need a different engine (e.g. Picovoice).

## Two pitfalls that must both be handled

1. **Feedback loop** — continuous recognition will transcribe ARIA's own TTS and re-trigger itself. Fix: pass `paused: ariaState !== "idle"` so the recognizer is torn down while ARIA is thinking/speaking and only listens when idle.

2. **Error/restart loop** — `continuous` recognition stops after silence, so `onend` must call `start()` again to stay alive. But blindly restarting on *fatal* errors (`not-allowed`, `service-not-allowed`, `audio-capture`) spins an endless error→end→start loop. Fix: a `fatal` flag set in `onerror` for those codes that gates the `onend` restart, plus the caller auto-disables the feature (sets `wakeEnabled=false`) on those same errors so the UI stops claiming it's listening.

**Why:** architect review flagged the restart loop as blocking; the feedback loop is the obvious-in-hindsight reason a naive continuous recognizer "hears itself."

**How to apply:** keep callbacks in refs (avoid tearing down the recognizer every render); only re-create the recognizer on `[enabled, paused, supported]`. Audio autoplay for the spoken reply must be unlocked from the toggle's click gesture (`stream.prepareAudio()`) — a wake-word trigger is not itself a user gesture.
