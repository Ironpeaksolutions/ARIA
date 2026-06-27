import { useState, useEffect, useRef } from "react";
import { AriaAvatar } from "@/components/avatar";
import { AvatarDesigner } from "@/components/avatar-designer";
import { loadAvatarConfig, saveAvatarConfig, DEFAULT_AVATAR_CONFIG, type AvatarConfig } from "@/lib/avatar";
import { useVoiceRecorder, useVoiceStream } from "@workspace/integrations-openai-ai-react";
import {
  useListOpenaiConversations,
  useCreateOpenaiConversation,
  useGetOpenaiConversation,
  getListOpenaiConversationsQueryKey,
  getGetOpenaiConversationQueryKey,
  useDeleteOpenaiConversation,
  useWebSearch,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Mic, MessageSquarePlus, Trash2, Menu, Search, Send, Globe, X, Brain, LayoutDashboard, Smile } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MemoriesPanel } from "@/components/memories-panel";

type AriaState = "idle" | "listening" | "processing" | "speaking";

export default function Home() {
  const queryClient = useQueryClient();
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [memoriesOpen, setMemoriesOpen] = useState(false);
  const [designerOpen, setDesignerOpen] = useState(false);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(DEFAULT_AVATAR_CONFIG);
  const [transcripts, setTranscripts] = useState<{ role: string; content: string; id: string }[]>([]);

  // Real-time voice state
  const [ariaState, setAriaState] = useState<AriaState>("idle");
  const [isPressing, setIsPressing] = useState(false);
  const [tempTranscript, setTempTranscript] = useState("");

  // Text input state
  const [textInput, setTextInput] = useState("");
  const [isStreamingText, setIsStreamingText] = useState(false);
  const [streamedTextResponse, setStreamedTextResponse] = useState("");

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchMutation = useWebSearch();
  const [searchResults, setSearchResults] = useState<{ query: string; answer: string; sources: any[] } | null>(null);

  // Conversations are stored in a single shared store.
  const convsQuery = useListOpenaiConversations({ query: { queryKey: getListOpenaiConversationsQueryKey() } });
  const conversations = convsQuery.data;
  const loadingConversations = convsQuery.isLoading;

  const conversationQuery = useGetOpenaiConversation(activeConversationId as number, {
    query: { enabled: !!activeConversationId, queryKey: getGetOpenaiConversationQueryKey(activeConversationId as number) },
  });
  const conversationData = conversationQuery.data;

  const createConversation = useCreateOpenaiConversation();
  const deleteConversation = useDeleteOpenaiConversation();
  const isCreating = createConversation.isPending;

  // Voice integration
  const recorder = useVoiceRecorder();
  const stream = useVoiceStream({
    workletPath: `${import.meta.env.BASE_URL}audio-playback-worklet.js`,
    onUserTranscript: (text) => {
      // Show what the user actually said as soon as it's transcribed.
      if (!text.trim()) return;
      setTranscripts((prev) => [...prev, { role: "user", content: text, id: `voice-${Date.now()}` }]);
    },
    onTranscript: (_event, fullText) => {
      setTempTranscript(fullText);
      if (ariaState !== "speaking") setAriaState("speaking");
    },
    onError: (err) => {
      console.error("Voice stream error:", err);
      setAriaState("idle");
      setTempTranscript("");
    },
  });
  const isVoiceActive = stream.playbackState === "playing";

  // Load the user's saved avatar design.
  useEffect(() => {
    setAvatarConfig(loadAvatarConfig());
  }, []);

  const handleSaveAvatar = (config: AvatarConfig) => {
    setAvatarConfig(config);
    saveAvatarConfig(config);
  };

  // Auto-create initial conversation if none exists
  useEffect(() => {
    if (!loadingConversations && conversations) {
      if (conversations.length === 0 && !isCreating) {
        createConversation.mutate(
          { data: { title: "ARIA Session" } },
          {
            onSuccess: (newConv) => {
              setActiveConversationId(newConv.id);
              queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
            },
          }
        );
      } else if (conversations.length > 0 && !activeConversationId) {
        setActiveConversationId(conversations[0].id);
      }
    }
  }, [conversations, loadingConversations, activeConversationId, isCreating, queryClient]);

  // Sync messages
  useEffect(() => {
    if (conversationData?.messages) {
      setTranscripts(
        conversationData.messages.map((m) => ({
          id: m.id.toString(),
          role: m.role,
          content: m.content,
        }))
      );
    }
  }, [conversationData]);

  // Reset state when streaming completes
  useEffect(() => {
    if (!isVoiceActive && ariaState === "speaking" && !isStreamingText) {
      setAriaState("idle");
      setTempTranscript("");
      if (activeConversationId) {
        queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
      }
    }
  }, [isVoiceActive, ariaState, activeConversationId, queryClient, isStreamingText]);

  // Handle push-to-talk
  const handlePointerDown = async () => {
    if (!activeConversationId) return;
    setIsPressing(true);
    setAriaState("listening");
    // Unlock audio playback inside this trusted gesture so ARIA can speak
    // later — the AudioContext must be created/resumed during a user action.
    void stream.prepareAudio();
    await recorder.startRecording();
  };

  const handlePointerUp = async () => {
    if (!isPressing || !activeConversationId) return;
    setIsPressing(false);
    setAriaState("processing");

    const blob = await recorder.stopRecording();
    if (blob) {
      await stream.streamVoiceResponse(`/api/openai/conversations/${activeConversationId}/voice-messages`, blob);
    } else {
      setAriaState("idle");
    }
  };

  const handleNewConversation = () => {
    const title = `ARIA Session ${conversations ? conversations.length + 1 : 1}`;
    createConversation.mutate(
      { data: { title } },
      {
        onSuccess: (newConv) => {
          setActiveConversationId(newConv.id);
          queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
          if (window.innerWidth < 768) setSidebarOpen(false);
        },
      }
    );
  };

  const handleDeleteConversation = (id: number) => {
    deleteConversation.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
          if (activeConversationId === id) setActiveConversationId(null);
        },
      }
    );
  };

  const sendTextMessage = async () => {
    if (!textInput.trim() || !activeConversationId || isStreamingText || ariaState !== "idle") return;

    const message = textInput;
    setTextInput("");
    setAriaState("processing");
    setIsStreamingText(true);
    setStreamedTextResponse("");

    // Optimistically add user message
    const optimisticId = Date.now().toString();
    setTranscripts((prev) => [...prev, { role: "user", content: message, id: optimisticId }]);

    try {
      const res = await fetch(`/api/aria/conversations/${activeConversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: message }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`Request failed (${res.status})`);
      }

      setAriaState("speaking");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.content) setStreamedTextResponse((prev) => prev + parsed.content);
            if (parsed.done) {
              /* finalize */
            }
          } catch {}
        }
      }
    } catch (e) {
      console.error("Text stream error:", e);
    } finally {
      setIsStreamingText(false);
      setAriaState("idle");
      setStreamedTextResponse("");
      queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
    }
  };

  const executeSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearchResults(null);
    searchMutation.mutate(
      { data: { query: searchQuery } },
      {
        onSuccess: (data) => {
          setSearchResults({ query: searchQuery, answer: data.answer, sources: data.sources });
          setSearchQuery("");
        },
      }
    );
  };

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [transcripts, streamedTextResponse, tempTranscript, searchResults, searchMutation.isPending]);

  return (
    <div className="flex h-[100dvh] w-full bg-background text-foreground overflow-hidden font-sans">
      {/* Sidebar */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border transform transition-transform duration-300 ease-in-out flex flex-col",
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          "md:relative"
        )}
      >
        <div className="p-4 border-b border-border flex justify-between items-center">
          <h2 className="text-lg font-mono font-bold text-primary tracking-widest uppercase">LOGS</h2>
          <Button variant="ghost" size="icon" onClick={handleNewConversation} disabled={isCreating}>
            <MessageSquarePlus className="w-5 h-5 text-primary" />
          </Button>
        </div>
        <div className="p-2 border-b border-border flex justify-between">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2 ml-2">Network</div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations?.map((conv) => (
            <div
              key={conv.id}
              className={cn(
                "group flex items-center justify-between p-3 rounded-md cursor-pointer transition-colors text-sm",
                activeConversationId === conv.id ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-muted"
              )}
              onClick={() => {
                setActiveConversationId(conv.id);
                if (window.innerWidth < 768) setSidebarOpen(false);
              }}
            >
              <span className="truncate">{conv.title}</span>
              <button
                className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteConversation(conv.id);
                }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col relative h-full">
        {/* Header */}
        <header className="absolute top-0 inset-x-0 p-4 flex justify-between items-center z-10">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <Menu className="w-6 h-6" />
          </Button>

          <div className="flex items-center gap-3 ml-auto">
            <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary/70">
              {ariaState === "idle" && "READY"}
              {ariaState === "listening" && "LISTENING..."}
              {ariaState === "processing" && "THINKING..."}
              {ariaState === "speaking" && "SPEAKING"}
            </div>
            <Link href="/dashboard">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                title="Command Center"
              >
                <LayoutDashboard className="w-5 h-5" />
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDesignerOpen(true)}
              className="text-muted-foreground hover:text-primary hover:bg-primary/10"
              title="Design ARIA"
            >
              <Smile className="w-5 h-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMemoriesOpen(true)}
              className="text-muted-foreground hover:text-primary hover:bg-primary/10"
              title="Memory"
            >
              <Brain className="w-5 h-5" />
            </Button>
          </div>
        </header>

        {/* Central Avatar Area */}
        <div className="flex-1 flex items-center justify-center relative">
          <button
            onClick={() => setDesignerOpen(true)}
            title="Design ARIA's look"
            className="group relative rounded-full focus:outline-none"
          >
            <AriaAvatar state={ariaState} config={avatarConfig} />
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-mono uppercase tracking-widest text-primary/80 bg-card/80 backdrop-blur px-2 py-1 rounded-full border border-primary/20 flex items-center gap-1">
              <Smile className="w-3 h-3" /> Customize
            </span>
          </button>
        </div>

        {/* Transcript Area */}
        <div className="h-48 md:h-64 overflow-y-auto p-4 md:p-8 space-y-4 bg-gradient-to-t from-background via-background to-transparent absolute bottom-[140px] inset-x-0 z-0 mask-image:linear-gradient(to_bottom,transparent,black_20%)">
          {searchResults && (
            <div className="max-w-2xl mx-auto mb-6 p-4 rounded-lg bg-accent/5 border border-accent/20">
              <div className="flex items-center gap-2 text-xs font-mono text-accent mb-2 uppercase tracking-widest">
                <Globe className="w-4 h-4" /> Web Search: {searchResults.query}
              </div>
              <div className="text-sm font-light text-foreground/90 mb-3">{searchResults.answer}</div>
              {searchResults.sources && searchResults.sources.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {searchResults.sources.map((s, i) => (
                    <a
                      key={i}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] truncate max-w-[200px] px-2 py-1 rounded bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
                    >
                      {s.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
          {searchMutation.isPending && (
            <div className="max-w-2xl mx-auto mb-6 flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
              <Search className="w-4 h-4 animate-spin" /> Searching the web...
            </div>
          )}

          {transcripts.map((msg) => (
            <div
              key={msg.id}
              className={cn("max-w-2xl mx-auto flex flex-col", msg.role === "user" ? "items-end" : "items-start")}
            >
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1 font-mono">
                {msg.role === "user" ? "Operator" : "Aria"}
              </span>
              <div
                className={cn(
                  "p-3 rounded-lg text-sm md:text-base max-w-[85%]",
                  msg.role === "user"
                    ? "bg-muted text-foreground rounded-tr-none"
                    : "bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light"
                )}
              >
                {msg.content}
              </div>
            </div>
          ))}

          {isStreamingText && streamedTextResponse && (
            <div className="max-w-2xl mx-auto flex flex-col items-start">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1 font-mono">Aria</span>
              <div className="p-3 rounded-lg text-sm md:text-base max-w-[85%] bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light animate-pulse">
                {streamedTextResponse}
              </div>
            </div>
          )}

          {tempTranscript && (
            <div className="max-w-2xl mx-auto flex flex-col items-start">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1 font-mono">Aria</span>
              <div className="p-3 rounded-lg text-sm md:text-base max-w-[85%] bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light animate-pulse">
                {tempTranscript}
              </div>
            </div>
          )}
          <div ref={transcriptEndRef} className="h-4" />
        </div>

        {/* Bottom Controls Area (Text Input + Mic) */}
        <div className="absolute bottom-6 inset-x-0 flex justify-center items-center z-20 px-4 md:px-8 gap-4 max-w-4xl mx-auto w-full">
          {searchOpen ? (
            <form onSubmit={executeSearch} className="flex-1 flex relative">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search the web..."
                className="w-full bg-card border border-border rounded-full py-3 pl-4 pr-12 text-sm text-foreground focus:outline-none focus:border-primary/50 transition-colors shadow-lg"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </form>
          ) : (
            <div className="flex-1 flex relative group">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendTextMessage();
                }}
                disabled={!activeConversationId || ariaState !== "idle"}
                placeholder="Message ARIA..."
                className="w-full bg-card/80 backdrop-blur border border-border rounded-full py-4 pl-6 pr-24 text-sm text-foreground focus:outline-none focus:border-primary/50 focus:bg-card transition-all shadow-lg disabled:opacity-50"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full w-8 h-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                  onClick={() => setSearchOpen(true)}
                  disabled={ariaState !== "idle"}
                >
                  <Search className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full w-8 h-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                  onClick={sendTextMessage}
                  disabled={!textInput.trim() || ariaState !== "idle"}
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          <div className="flex-shrink-0">
            <button
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onContextMenu={(e) => e.preventDefault()}
              disabled={!activeConversationId || isVoiceActive || ariaState === "processing"}
              className={cn(
                "w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center transition-all duration-300 outline-none select-none touch-none",
                isPressing
                  ? "bg-primary text-background scale-95 shadow-[0_0_30px_rgba(0,255,255,0.6)]"
                  : "bg-card text-primary border-2 border-primary/50 hover:border-primary hover:bg-primary/10 shadow-lg",
                (!activeConversationId || ariaState === "processing" || isVoiceActive) &&
                  "opacity-50 cursor-not-allowed grayscale"
              )}
            >
              <Mic className={cn("w-6 h-6 md:w-8 md:h-8 transition-transform", isPressing && "scale-110")} />
            </button>
          </div>
        </div>
      </div>
      <MemoriesPanel open={memoriesOpen} onClose={() => setMemoriesOpen(false)} />
      <AvatarDesigner
        open={designerOpen}
        config={avatarConfig}
        onClose={() => setDesignerOpen(false)}
        onSave={handleSaveAvatar}
      />
    </div>
  );
}
