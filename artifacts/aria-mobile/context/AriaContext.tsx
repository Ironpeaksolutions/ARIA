import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { fetch } from "expo/fetch";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { playTTS, stopAudio } from "@/utils/audio";
import { authHeaders } from "@/utils/authToken";

export type Model = "auto" | "gpt" | "claude" | "gemini";
export type OrbState = "idle" | "listen" | "process" | "speak";

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  model: Model;
  routedTo?: "gpt" | "claude" | "gemini";
  createdAt: Date;
}

export interface Conversation {
  id: number;
  title: string;
  createdAt: string;
  model: Model;
}

export interface TimerState {
  secondsLeft: number;
  totalSeconds: number;
  label: string;
  isFinished: boolean;
  isActive: boolean;
}

interface AriaContextValue {
  model: Model;
  setModel: (m: Model) => void;
  orbState: OrbState;
  messages: Message[];
  conversations: Conversation[];
  activeConversationId: number | null;
  isStreaming: boolean;
  isRecording: boolean;
  isSpeaking: boolean;
  ttsEnabled: boolean;
  autoListenEnabled: boolean;
  timer: TimerState | null;
  toggleTts: () => void;
  toggleAutoListen: () => void;
  dismissTimer: () => void;
  sendTextMessage: (text: string) => Promise<void>;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  startNewConversation: () => void;
  loadConversation: (conv: Conversation) => Promise<void>;
  fetchConversations: () => Promise<void>;
  deleteConversation: (id: number, model: Model) => Promise<void>;
}

const AriaContext = createContext<AriaContextValue | null>(null);

function getBaseUrl(): string {
  return `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
}

function getModelPath(model: Model): string {
  if (model === "claude") return "anthropic";
  if (model === "gemini") return "gemini";
  if (model === "auto") return "auto";
  return "openai";
}

function makeId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const ah = await authHeaders();
  return fetch(url, {
    ...options,
    headers: { ...ah, ...(options.headers as Record<string, string> || {}) },
  });
}

// ─── Client-side instant responses ───────────────────────────────────────────

function detectTimeQuery(text: string): string | null {
  const lower = text.toLowerCase().trim();
  if (/\b(what'?s? the time|what time is it|current time|tell me the time)\b/.test(lower)) {
    const now = new Date();
    return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return null;
}

function detectDateQuery(text: string): string | null {
  const lower = text.toLowerCase().trim();
  if (/\b(what'?s? (today'?s? date|the date)|what day is it|today'?s? date|current date)\b/.test(lower)) {
    return new Date().toLocaleDateString([], { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  }
  return null;
}

interface TimerMatch {
  totalSeconds: number;
  label: string;
}

function detectTimerRequest(text: string): TimerMatch | null {
  const lower = text.toLowerCase();
  const isTimer = /\b(set|start|create)?\s*(a\s+)?timer\b|\bremind me in\b|\bcount down\b/.test(lower);
  if (!isTimer) return null;

  let totalSeconds = 0;
  let label = "";

  const hourMatch = lower.match(/(\d+)\s*hour/);
  const minMatch = lower.match(/(\d+)\s*(minute|min)/);
  const secMatch = lower.match(/(\d+)\s*(second|sec)/);

  if (hourMatch) totalSeconds += parseInt(hourMatch[1]) * 3600;
  if (minMatch) totalSeconds += parseInt(minMatch[1]) * 60;
  if (secMatch) totalSeconds += parseInt(secMatch[1]);

  if (totalSeconds === 0) return null;

  const parts: string[] = [];
  if (hourMatch) parts.push(`${hourMatch[1]} hour${parseInt(hourMatch[1]) !== 1 ? "s" : ""}`);
  if (minMatch) parts.push(`${minMatch[1]} minute${parseInt(minMatch[1]) !== 1 ? "s" : ""}`);
  if (secMatch) parts.push(`${secMatch[1]} second${parseInt(secMatch[1]) !== 1 ? "s" : ""}`);
  label = parts.join(" ");

  return { totalSeconds, label };
}

export function AriaProvider({ children }: { children: React.ReactNode }) {
  const [model, setModel] = useState<Model>("auto");
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [autoListenEnabled, setAutoListenEnabled] = useState(false);
  const [timer, setTimer] = useState<TimerState | null>(null);
  const activeConvIdRef = useRef<number | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoListenRef = useRef(false);
  const isRecordingRef = useRef(false);
  const isStreamingRef = useRef(false);

  useEffect(() => { autoListenRef.current = autoListenEnabled; }, [autoListenEnabled]);
  useEffect(() => { isRecordingRef.current = isRecording; }, [isRecording]);
  useEffect(() => { isStreamingRef.current = isStreaming; }, [isStreaming]);

  // ─── Timer tick ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!timer?.isActive) return;
    timerIntervalRef.current = setInterval(() => {
      setTimer((prev) => {
        if (!prev || !prev.isActive) return prev;
        const next = prev.secondsLeft - 1;
        if (next <= 0) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return { ...prev, secondsLeft: 0, isFinished: true, isActive: false };
        }
        return { ...prev, secondsLeft: next };
      });
    }, 1000);
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [timer?.isActive]);

  const dismissTimer = useCallback(() => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setTimer(null);
  }, []);

  const toggleTts = useCallback(() => {
    setTtsEnabled((prev) => {
      if (prev) stopAudio().catch(() => {});
      return !prev;
    });
  }, []);

  const toggleAutoListen = useCallback(() => {
    setAutoListenEnabled((prev) => !prev);
  }, []);

  const speakText = useCallback(async (text: string, enabled: boolean) => {
    if (!enabled || !text.trim()) {
      if (autoListenRef.current && !isRecordingRef.current && !isStreamingRef.current) {
        setTimeout(() => startRecordingInternal(), 600);
      }
      return;
    }
    setIsSpeaking(true);
    setOrbState("speak");
    try {
      await playTTS(getBaseUrl(), text);
    } finally {
      setIsSpeaking(false);
      setOrbState("idle");
      if (autoListenRef.current && !isRecordingRef.current && !isStreamingRef.current) {
        setTimeout(() => startRecordingInternal(), 400);
      }
    }
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      const base = getBaseUrl();
      const paths = ["openai", "anthropic", "gemini", "auto"] as const;
      const modelKeys: Model[] = ["gpt", "claude", "gemini", "auto"];
      const results = await Promise.all(
        paths.map((p) =>
          apiFetch(`${base}/api/${p}/conversations`)
            .then((r) => r.json() as Promise<Array<{ id: number; title: string; createdAt: string }>>)
            .catch(() => [] as Array<{ id: number; title: string; createdAt: string }>)
        )
      );
      const seen = new Set<number>();
      const all: Conversation[] = [];
      results.forEach((list, i) => {
        list.forEach((c) => {
          if (!seen.has(c.id)) {
            seen.add(c.id);
            all.push({ ...c, model: modelKeys[i] });
          }
        });
      });
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setConversations(all);
    } catch (e) {
      console.error("fetchConversations error", e);
    }
  }, []);

  const startNewConversation = useCallback(() => {
    setMessages([]);
    setActiveConversationId(null);
    activeConvIdRef.current = null;
  }, []);

  const loadConversation = useCallback(async (conv: Conversation) => {
    try {
      const base = getBaseUrl();
      const path = getModelPath(conv.model);
      const resp = await apiFetch(`${base}/api/${path}/conversations/${conv.id}`);
      const data = await resp.json() as { messages: Array<{ id: number; role: string; content: string; createdAt: string }> };
      const loaded: Message[] = data.messages.map((m) => ({
        id: m.id.toString(),
        role: m.role as "user" | "assistant",
        content: m.content,
        model: conv.model,
        createdAt: new Date(m.createdAt),
      }));
      setMessages(loaded.reverse());
      setModel(conv.model);
      setActiveConversationId(conv.id);
      activeConvIdRef.current = conv.id;
    } catch (e) {
      console.error("loadConversation error", e);
    }
  }, []);

  const deleteConversation = useCallback(async (id: number, convModel: Model) => {
    try {
      const base = getBaseUrl();
      const path = getModelPath(convModel);
      await apiFetch(`${base}/api/${path}/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvIdRef.current === id) {
        setMessages([]);
        setActiveConversationId(null);
        activeConvIdRef.current = null;
      }
    } catch (e) {
      console.error("deleteConversation error", e);
    }
  }, []);

  // ─── Instant client-side response handler ──────────────────────────────────
  const handleInstantResponse = useCallback((text: string, capturedModel: Model, capturedTts: boolean): boolean => {
    const timeResp = detectTimeQuery(text);
    if (timeResp) {
      const reply = `It's ${timeResp}.`;
      const userMsg: Message = { id: makeId(), role: "user", content: text, model: capturedModel, createdAt: new Date() };
      const asstMsg: Message = { id: makeId(), role: "assistant", content: reply, model: capturedModel, createdAt: new Date() };
      setMessages((prev) => [asstMsg, userMsg, ...prev]);
      speakText(reply, capturedTts);
      return true;
    }

    const dateResp = detectDateQuery(text);
    if (dateResp) {
      const reply = `Today is ${dateResp}.`;
      const userMsg: Message = { id: makeId(), role: "user", content: text, model: capturedModel, createdAt: new Date() };
      const asstMsg: Message = { id: makeId(), role: "assistant", content: reply, model: capturedModel, createdAt: new Date() };
      setMessages((prev) => [asstMsg, userMsg, ...prev]);
      speakText(reply, capturedTts);
      return true;
    }

    const timerMatch = detectTimerRequest(text);
    if (timerMatch) {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      setTimer({ secondsLeft: timerMatch.totalSeconds, totalSeconds: timerMatch.totalSeconds, label: timerMatch.label, isFinished: false, isActive: true });
      const reply = `Timer set for ${timerMatch.label}.`;
      const userMsg: Message = { id: makeId(), role: "user", content: text, model: capturedModel, createdAt: new Date() };
      const asstMsg: Message = { id: makeId(), role: "assistant", content: reply, model: capturedModel, createdAt: new Date() };
      setMessages((prev) => [asstMsg, userMsg, ...prev]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      speakText(reply, capturedTts);
      return true;
    }

    return false;
  }, [speakText]);

  const sendTextMessage = useCallback(async (text: string) => {
    if (!text.trim() || isStreaming) return;
    const capturedModel = model;
    const capturedTts = ttsEnabled;

    if (handleInstantResponse(text.trim(), capturedModel, capturedTts)) return;

    const base = getBaseUrl();
    const path = getModelPath(capturedModel);

    const userMsg: Message = { id: makeId(), role: "user", content: text.trim(), model: capturedModel, createdAt: new Date() };
    setMessages((prev) => [userMsg, ...prev]);
    setIsStreaming(true);
    setOrbState("process");

    try {
      let convId = activeConvIdRef.current;
      if (!convId) {
        const createResp = await apiFetch(`${base}/api/${path}/conversations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: text.trim().slice(0, 50) }),
        });
        const created = await createResp.json() as { id: number };
        convId = created.id;
        setActiveConversationId(convId);
        activeConvIdRef.current = convId;
      }

      const assistantId = makeId();
      setMessages((prev) => [{ id: assistantId, role: "assistant", content: "", model: capturedModel, createdAt: new Date() }, ...prev]);

      const resp = await apiFetch(`${base}/api/${path}/conversations/${convId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ content: text.trim() }),
      });

      const reader = resp.body?.getReader();
      if (!reader) throw new Error("No response body");
      const decoder = new TextDecoder();
      let buffer = "";
      let fullResponse = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data) as { content?: string; routedTo?: "gpt" | "claude" | "gemini" };
            if (parsed.routedTo) {
              setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, routedTo: parsed.routedTo, model: parsed.routedTo! } : m));
            }
            if (parsed.content) {
              fullResponse += parsed.content;
              setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, content: m.content + parsed.content } : m));
            }
          } catch {}
        }
      }

      setIsStreaming(false);
      await fetchConversations();
      await speakText(fullResponse, capturedTts);
    } catch {
      setIsStreaming(false);
      setOrbState("idle");
      setMessages((prev) => [{ id: makeId(), role: "assistant", content: "Something went wrong. Please try again.", model: capturedModel, createdAt: new Date() }, ...prev]);
    }
  }, [model, isStreaming, ttsEnabled, fetchConversations, speakText, handleInstantResponse]);

  // ─── Voice recording ────────────────────────────────────────────────────────

  async function startRecordingInternal() {
    if (isRecordingRef.current || isStreamingRef.current) return;
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") return;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      isRecordingRef.current = true;
      setIsRecording(true);
      setOrbState("listen");
    } catch (e) {
      console.error("startRecordingInternal error", e);
    }
  }

  const startRecording = useCallback(async () => {
    await startRecordingInternal();
  }, []);

  const stopRecording = useCallback(async () => {
    if (!isRecording || !recordingRef.current) return;
    setIsRecording(false);
    isRecordingRef.current = false;
    setOrbState("process");
    setIsStreaming(true);
    isStreamingRef.current = true;

    const base = getBaseUrl();
    const capturedModel = model;
    const capturedTts = ttsEnabled;

    try {
      const recording = recordingRef.current;
      recordingRef.current = null;
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });

      const uri = recording.getURI();
      if (!uri) throw new Error("No recording URI");

      const response = await fetch(uri);
      const blob = await response.blob();
      const fileReader = new FileReader();
      const audioBase64 = await new Promise<string>((resolve, reject) => {
        fileReader.onload = () => resolve((fileReader.result as string).split(",")[1]);
        fileReader.onerror = reject;
        fileReader.readAsDataURL(blob);
      });

      let convId = activeConvIdRef.current;
      if (!convId) {
        const createResp = await apiFetch(`${base}/api/openai/conversations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Voice conversation" }),
        });
        const created = await createResp.json() as { id: number };
        convId = created.id;
        setActiveConversationId(convId);
        activeConvIdRef.current = convId;
      }

      const userMsgId = makeId();
      const assistantMsgId = makeId();
      setMessages((prev) => [
        { id: assistantMsgId, role: "assistant", content: "", model: capturedModel, createdAt: new Date() },
        { id: userMsgId, role: "user", content: "🎤 ...", model: capturedModel, createdAt: new Date() },
        ...prev,
      ]);
      setOrbState("speak");

      const voiceResp = await apiFetch(`${base}/api/openai/conversations/${convId}/voice-messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ audio: audioBase64 }),
      });

      const voiceReader = voiceResp.body?.getReader();
      if (!voiceReader) throw new Error("No voice response body");
      const decoder = new TextDecoder();
      let voiceBuffer = "";
      let userTranscript = "";
      let fullAssistantText = "";

      while (true) {
        const { done, value } = await voiceReader.read();
        if (done) break;
        voiceBuffer += decoder.decode(value, { stream: true });
        const lines = voiceBuffer.split("\n");
        voiceBuffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          try {
            const parsed = JSON.parse(data) as { type?: string; data?: string };
            if (parsed.type === "user_transcript" && parsed.data) {
              userTranscript = parsed.data;
              setMessages((prev) => prev.map((m) => m.id === userMsgId ? { ...m, content: parsed.data! } : m));
            }
            if (parsed.type === "transcript" && parsed.data) {
              fullAssistantText += parsed.data;
              setMessages((prev) => prev.map((m) => m.id === assistantMsgId ? { ...m, content: m.content + parsed.data } : m));
            }
          } catch {}
        }
      }

      if (userTranscript) {
        const matched = handleInstantResponse(userTranscript, capturedModel, capturedTts);
        if (matched) {
          setMessages((prev) => prev.filter((m) => m.id !== userMsgId && m.id !== assistantMsgId));
          setIsStreaming(false);
          isStreamingRef.current = false;
          await fetchConversations();
          return;
        }
      }

      setIsStreaming(false);
      isStreamingRef.current = false;
      await fetchConversations();
      await speakText(fullAssistantText, capturedTts);
    } catch (e) {
      console.error("stopRecording error", e);
      setIsStreaming(false);
      isStreamingRef.current = false;
      setOrbState("idle");
      setMessages((prev) => [{ id: makeId(), role: "assistant", content: "Voice message failed. Please try again.", model: capturedModel, createdAt: new Date() }, ...prev]);
    }
  }, [isRecording, model, ttsEnabled, fetchConversations, speakText, handleInstantResponse]);

  return (
    <AriaContext.Provider value={{
      model, setModel, orbState, messages, conversations,
      activeConversationId, isStreaming, isRecording, isSpeaking,
      ttsEnabled, autoListenEnabled, timer,
      toggleTts, toggleAutoListen, dismissTimer,
      sendTextMessage, startRecording, stopRecording,
      startNewConversation, loadConversation, fetchConversations, deleteConversation,
    }}>
      {children}
    </AriaContext.Provider>
  );
}

export function useAria() {
  const ctx = useContext(AriaContext);
  if (!ctx) throw new Error("useAria must be used within AriaProvider");
  return ctx;
}
