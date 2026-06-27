---
name: ARIA voice/SSE + TTS playback contracts
description: Non-obvious contracts and races when streaming audio/text SSE through useVoiceStream in the ARIA app
---

# Voice / SSE / TTS contracts

## SSE event shape contract
The `useVoiceStream` client parser only accepts **typed** events. Any server SSE
route that the voice hook consumes must emit `{ type: "audio", data }`,
`{ type: "error", error }`, or `{ done: true }`. Emitting a bare `{ error }`
(no `type`) makes the client throw "Received unexpected SSE event shape".
**Why:** a bare-error catch block caused a hard client failure that looked like a
parsing bug. **How to apply:** when adding/curating any route streamed via
`streamVoiceResponse`/`streamSpeech`, keep the typed shape and guard the catch
with `writableEnded`/`headersSent` before writing the error event.

## Auto-speak for text replies — idle-reset race
ARIA speaks text replies via a separate TTS endpoint after the text stream ends.
The avatar `ariaState` returns to "idle" via an effect gated on
`!isVoiceActive && !isStreamingText`. There is a window between the text stream's
`finally` (sets isStreamingText=false) and TTS playback actually starting
(isVoiceActive still false) where the effect would prematurely reset to idle.
**Fix:** an `isSpeakingText` boolean set true *before* awaiting TTS and false in
its finally, added to the reset-effect guard. **How to apply:** any new path that
plays audio after a non-audio stream must hold a "speaking" flag across the gap so
the idle-reset effect doesn't fire mid-handoff.

## Shared activeRequestRef — mic can abort TTS
`streamVoiceResponse` and `streamSpeech` share one `activeRequestRef` and abort
any in-flight request on start. So starting the mic while a TTS reply is playing
aborts it. Mic press is disabled unless `ariaState === "idle"` (allowing
"listening" so press/release works) and `!isSpeakingText`. Keep that guard if you
touch the mic button or add new audio sources.

## AudioContext gesture unlock
Audio playback must be unlocked inside a trusted user gesture. Both the mic
pointer-down and the text Send handler call `void stream.prepareAudio()`
synchronously so a later TTS reply can play. Don't move that call after an await.
