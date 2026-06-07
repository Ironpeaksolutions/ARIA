import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { fetch } from "expo/fetch";
import { Audio } from "expo-av";
import { playTTS, stopAudio } from "@/utils/audio";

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
  toggleTts: () => void;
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
  const activeConvIdRef = useRef<number | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);

  const toggleTts = useCallback(() => {
    setTtsEnabled((prev) => {
      if (prev) stopAudio().catch(() => {});
      return !prev;
    });
  }, []);

  const speakText = useCallback(async (text: string, enabled: boolean) => {
    if (!enabled || !text.trim()) return;
    setIsSpeaking(true);
    setOrbState("speak");
    try {
      await playTTS(getBaseUrl(), text);
    } finally {
      setIsSpeaking(false);
      setOrbState("idle");
    }
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      const base = getBaseUrl();
      const paths = ["openai", "anthropic", "gemini", "auto"] as const;
      const modelKeys: Model[] = ["gpt", "claude", "gemini", "auto"];
      const results = await Promise.all(
        paths.map((p) =>
          fetch(`${base}/api/${p}/conversations`)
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
      const resp = await fetch(`${base}/api/${path}/conversations/${conv.id}`);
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
      await fetch(`${base}/api/${path}/conversations/${id}`, { method: "DELETE" });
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

  const sendTextMessage = useCallback(async (text: string) => {
    if (!text.trim() || isStreaming) return;
    const base = getBaseUrl();
    const capturedModel = model;
    const capturedTts = ttsEnabled;
    const path = getModelPath(capturedModel);

    const userMsg: Message = {
      id: makeId(),
      role: "user",
      content: text.trim(),
      model: capturedModel,
      createdAt: new Date(),
    };
    setMessages((prev) => [userMsg, ...prev]);
    setIsStreaming(true);
    setOrbState("process");

    try {
      let convId = activeConvIdRef.current;
      if (!convId) {
        const createResp = await fetch(`${base}/api/${path}/conversations`, {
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
      const assistantMsg: Message = {
        id: assistantId,
        role: "assistant",
        content: "",
        model: capturedModel,
        createdAt: new Date(),
      };
      setMessages((prev) => [assistantMsg, ...prev]);

      const resp = await fetch(`${base}/api/${path}/conversations/${convId}/messages`, {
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
            const parsed = JSON.parse(data) as { content?: string; routedTo?: "gpt" | "claude" | "gemini"; done?: boolean };
            if (parsed.routedTo) {
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, routedTo: parsed.routedTo, model: parsed.routedTo! } : m))
              );
            }
            if (parsed.content) {
              fullResponse += parsed.content;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + parsed.content } : m))
              );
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
      const errMsg: Message = {
        id: makeId(),
        role: "assistant",
        content: "Something went wrong. Please try again.",
        model: capturedModel,
        createdAt: new Date(),
      };
      setMessages((prev) => [errMsg, ...prev]);
    }
  }, [model, isStreaming, ttsEnabled, fetchConversations, speakText]);

  const startRecording = useCallback(async () => {
    if (isRecording || isStreaming) return;
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") return;

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      setIsRecording(true);
      setOrbState("listen");
    } catch (e) {
      console.error("startRecording error", e);
    }
  }, [isRecording, isStreaming]);

  const stopRecording = useCallback(async () => {
    if (!isRecording || !recordingRef.current) return;
    setIsRecording(false);
    setOrbState("process");
    setIsStreaming(true);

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
      const reader = new FileReader();
      const audioBase64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(",")[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      let convId = activeConvIdRef.current;
      if (!convId) {
        const createResp = await fetch(`${base}/api/openai/conversations`, {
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
      const userMsg: Message = { id: userMsgId, role: "user", content: "🎤 ...", model: capturedModel, createdAt: new Date() };
      const assistantMsg: Message = { id: assistantMsgId, role: "assistant", content: "", model: capturedModel, createdAt: new Date() };
      setMessages((prev) => [assistantMsg, userMsg, ...prev]);
      setOrbState("speak");

      const voiceResp = await fetch(`${base}/api/openai/conversations/${convId}/voice-messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ audio: audioBase64 }),
      });

      const voiceReader = voiceResp.body?.getReader();
      if (!voiceReader) throw new Error("No voice response body");
      const decoder = new TextDecoder();
      let buffer = "";
      let fullAssistantText = "";

      while (true) {
        const { done, value } = await voiceReader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          try {
            const parsed = JSON.parse(data) as { type?: string; data?: string; done?: boolean; error?: string };
            if (parsed.type === "user_transcript" && parsed.data) {
              setMessages((prev) =>
                prev.map((m) => (m.id === userMsgId ? { ...m, content: parsed.data! } : m))
              );
            }
            if (parsed.type === "transcript" && parsed.data) {
              fullAssistantText += parsed.data;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantMsgId ? { ...m, content: m.content + parsed.data } : m))
              );
            }
          } catch {}
        }
      }

      setIsStreaming(false);
      await fetchConversations();
      await speakText(fullAssistantText, capturedTts);
    } catch (e) {
      console.error("stopRecording error", e);
      setIsStreaming(false);
      setOrbState("idle");
      const errMsg: Message = {
        id: makeId(),
        role: "assistant",
        content: "Voice message failed. Please try again.",
        model: capturedModel,
        createdAt: new Date(),
      };
      setMessages((prev) => [errMsg, ...prev]);
    }
  }, [isRecording, model, ttsEnabled, fetchConversations, speakText]);

  return (
    <AriaContext.Provider
      value={{
        model, setModel, orbState, messages, conversations,
        activeConversationId, isStreaming, isRecording, isSpeaking,
        ttsEnabled, toggleTts,
        sendTextMessage, startRecording, stopRecording,
        startNewConversation, loadConversation, fetchConversations, deleteConversation,
      }}
    >
      {children}
    </AriaContext.Provider>
  );
}

export function useAria() {
  const ctx = useContext(AriaContext);
  if (!ctx) throw new Error("useAria must be used within AriaProvider");
  return ctx;
}
