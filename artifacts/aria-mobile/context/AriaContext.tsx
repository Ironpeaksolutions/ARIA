import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { fetch } from "expo/fetch";

export type Model = "gpt" | "claude" | "gemini";
export type OrbState = "idle" | "listen" | "process" | "speak";

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  model: Model;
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
  sendTextMessage: (text: string) => Promise<void>;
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
  if (model === "gpt") return "openai";
  if (model === "claude") return "anthropic";
  return "gemini";
}

function makeId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

export function AriaProvider({ children }: { children: React.ReactNode }) {
  const [model, setModel] = useState<Model>("gpt");
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const activeConvIdRef = useRef<number | null>(null);

  const fetchConversations = useCallback(async () => {
    try {
      const base = getBaseUrl();
      const paths = ["openai", "anthropic", "gemini"];
      const modelKeys: Model[] = ["gpt", "claude", "gemini"];
      const results = await Promise.all(
        paths.map((p) => fetch(`${base}/api/${p}/conversations`).then((r) => r.json() as Promise<Array<{ id: number; title: string; createdAt: string }>>))
      );
      const all: Conversation[] = [];
      results.forEach((list, i) => {
        list.forEach((c) => all.push({ ...c, model: modelKeys[i] }));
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
      setMessages(loaded);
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
      setConversations((prev) => prev.filter((c) => !(c.id === id && c.model === convModel)));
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
    const path = getModelPath(model);
    const capturedModel = model;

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
      setOrbState("speak");

      const resp = await fetch(`${base}/api/${path}/conversations/${convId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ content: text.trim() }),
      });

      const reader = resp.body?.getReader();
      if (!reader) throw new Error("No response body");
      const decoder = new TextDecoder();
      let buffer = "";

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
            const parsed = JSON.parse(data) as { content?: string };
            if (parsed.content) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + parsed.content } : m
                )
              );
            }
          } catch {}
        }
      }

      await fetchConversations();
    } catch (e) {
      console.error("sendTextMessage error", e);
      const errMsg: Message = {
        id: makeId(),
        role: "assistant",
        content: "Sorry, something went wrong. Please try again.",
        model: capturedModel,
        createdAt: new Date(),
      };
      setMessages((prev) => [errMsg, ...prev]);
    } finally {
      setIsStreaming(false);
      setOrbState("idle");
    }
  }, [model, isStreaming, fetchConversations]);

  return (
    <AriaContext.Provider
      value={{
        model,
        setModel,
        orbState,
        messages,
        conversations,
        activeConversationId,
        isStreaming,
        sendTextMessage,
        startNewConversation,
        loadConversation,
        fetchConversations,
        deleteConversation,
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
