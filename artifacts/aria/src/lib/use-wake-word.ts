import { useEffect, useRef, useState } from "react";

/**
 * Minimal types for the Web Speech API. The DOM lib does not ship these in all
 * TS configurations, and Chromium exposes the prefixed `webkitSpeechRecognition`.
 */
interface SRAlternative {
  transcript: string;
  confidence: number;
}
interface SRResult {
  readonly length: number;
  isFinal: boolean;
  [index: number]: SRAlternative;
}
interface SRResultList {
  readonly length: number;
  [index: number]: SRResult;
}
interface SREvent extends Event {
  resultIndex: number;
  results: SRResultList;
}
interface SRErrorEvent extends Event {
  error: string;
  message: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor }).webkitSpeechRecognition ||
    null
  );
}

/**
 * Wake-word phrases. "aria" is frequently transcribed as "area"/"arya", so we
 * accept those too. Bare forms only count when the utterance *starts* with them,
 * to avoid firing on any sentence that merely mentions the word.
 */
const PREFIXED_TRIGGERS = [
  "hey aria",
  "hi aria",
  "okay aria",
  "ok aria",
  "hey area",
  "hi area",
  "hey arya",
  "hey maria",
];
const BARE_TRIGGERS = ["aria", "area", "arya"];

function extractCommand(raw: string): { matched: boolean; command: string } {
  const t = raw.toLowerCase().trim();
  for (const trigger of PREFIXED_TRIGGERS) {
    const idx = t.indexOf(trigger);
    if (idx !== -1) {
      const command = t.slice(idx + trigger.length).replace(/^[\s,.!?]+/, "").trim();
      return { matched: true, command };
    }
  }
  for (const trigger of BARE_TRIGGERS) {
    if (t === trigger || t.startsWith(trigger + " ") || t.startsWith(trigger + ",")) {
      const command = t.slice(trigger.length).replace(/^[\s,.!?]+/, "").trim();
      return { matched: true, command };
    }
  }
  return { matched: false, command: "" };
}

interface UseWakeWordOptions {
  /** Master switch — when false the microphone is released entirely. */
  enabled: boolean;
  /** Pause listening (e.g. while ARIA is thinking/speaking) without releasing intent. */
  paused?: boolean;
  /** Fired when a full command is ready (either spoken with the wake word or right after it). */
  onWake: (command: string) => void;
  /** Fired when the wake word is heard alone and ARIA starts waiting for a command. */
  onWakeDetected?: () => void;
  /** Fired when the post-wake command window times out with no speech. */
  onCaptureEnd?: () => void;
  /** Fired on a non-benign recognition error. */
  onError?: (error: string) => void;
}

export function useWakeWord({
  enabled,
  paused = false,
  onWake,
  onWakeDetected,
  onCaptureEnd,
  onError,
}: UseWakeWordOptions) {
  const [supported] = useState(() => getRecognitionCtor() !== null);
  const [listening, setListening] = useState(false);

  // Keep latest callbacks in refs so the recognition instance isn't torn down on
  // every render just because a closure changed.
  const onWakeRef = useRef(onWake);
  const onWakeDetectedRef = useRef(onWakeDetected);
  const onCaptureEndRef = useRef(onCaptureEnd);
  const onErrorRef = useRef(onError);
  onWakeRef.current = onWake;
  onWakeDetectedRef.current = onWakeDetected;
  onCaptureEndRef.current = onCaptureEnd;
  onErrorRef.current = onError;

  const captureModeRef = useRef(false);
  const captureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const Ctor = getRecognitionCtor();
    if (!enabled || paused || !Ctor) {
      setListening(false);
      return;
    }

    let stopped = false;
    // Fatal permission/hardware errors must not auto-restart, or the engine
    // churns through an endless error→end→start loop.
    let fatal = false;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = false;

    const clearCaptureTimeout = () => {
      if (captureTimeoutRef.current) {
        clearTimeout(captureTimeoutRef.current);
        captureTimeoutRef.current = null;
      }
    };

    rec.onstart = () => {
      if (!stopped) setListening(true);
    };

    rec.onend = () => {
      setListening(false);
      // The engine stops itself after silence; keep it alive while still wanted.
      if (!stopped && !fatal) {
        try {
          rec.start();
        } catch {
          /* already starting — ignore */
        }
      }
    };

    rec.onerror = (e) => {
      // "no-speech" and "aborted" are routine during continuous listening.
      if (e.error === "no-speech" || e.error === "aborted") return;
      // Permission/hardware failures are terminal — stop restarting so we don't
      // spin in an error loop, and let the caller turn the feature off.
      if (
        e.error === "not-allowed" ||
        e.error === "service-not-allowed" ||
        e.error === "audio-capture"
      ) {
        fatal = true;
      }
      onErrorRef.current?.(e.error);
    };

    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (!result.isFinal) continue;
        const transcript = (result[0]?.transcript ?? "").trim();
        if (!transcript) continue;

        if (captureModeRef.current) {
          captureModeRef.current = false;
          clearCaptureTimeout();
          onWakeRef.current(transcript);
          return;
        }

        const { matched, command } = extractCommand(transcript);
        if (!matched) continue;

        if (command) {
          onWakeRef.current(command);
        } else {
          // Heard "Hey ARIA" alone — wait briefly for the actual command.
          captureModeRef.current = true;
          onWakeDetectedRef.current?.();
          captureTimeoutRef.current = setTimeout(() => {
            captureModeRef.current = false;
            captureTimeoutRef.current = null;
            onCaptureEndRef.current?.();
          }, 8000);
        }
        return;
      }
    };

    try {
      rec.start();
    } catch {
      /* ignore */
    }

    return () => {
      stopped = true;
      clearCaptureTimeout();
      captureModeRef.current = false;
      rec.onresult = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onstart = null;
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      setListening(false);
    };
  }, [enabled, paused, supported]);

  return { supported, listening };
}
