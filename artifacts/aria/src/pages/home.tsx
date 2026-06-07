import { useState, useEffect, useRef } from "react";
import { Orb } from "@/components/orb";
import { useVoiceRecorder, useVoiceStream } from "@workspace/integrations-openai-ai-react";
import { 
  useListOpenaiConversations, 
  useCreateOpenaiConversation, 
  useGetOpenaiConversation, 
  getListOpenaiConversationsQueryKey,
  getGetOpenaiConversationQueryKey,
  useDeleteOpenaiConversation
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Mic, MessageSquarePlus, Trash2, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type AriaState = "idle" | "listening" | "processing" | "speaking";

export default function Home() {
  const queryClient = useQueryClient();
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [transcripts, setTranscripts] = useState<{ role: string; content: string; id: string }[]>([]);
  
  // Real-time voice state
  const [ariaState, setAriaState] = useState<AriaState>("idle");
  const [isPressing, setIsPressing] = useState(false);
  const [tempTranscript, setTempTranscript] = useState("");

  // Queries
  const { data: conversations, isLoading: loadingConversations } = useListOpenaiConversations({
    query: { queryKey: getListOpenaiConversationsQueryKey() }
  });

  const { data: conversationData, isLoading: loadingMessages } = useGetOpenaiConversation(
    activeConversationId as number,
    { query: { enabled: !!activeConversationId, queryKey: getGetOpenaiConversationQueryKey(activeConversationId as number) } }
  );

  const createConversation = useCreateOpenaiConversation();
  const deleteConversation = useDeleteOpenaiConversation();

  // Voice Integration
  const recorder = useVoiceRecorder();
  const stream = useVoiceStream({
    workletPath: `${import.meta.env.BASE_URL}audio-playback-worklet.js`,
    onTranscript: (event, fullText) => {
      setTempTranscript(fullText);
      if (ariaState !== "speaking") setAriaState("speaking");
    },
    onError: (err) => {
      console.error("Voice stream error:", err);
      setAriaState("idle");
      setTempTranscript("");
    },
  });

  // Auto-create initial conversation if none exists
  useEffect(() => {
    if (!loadingConversations && conversations) {
      if (conversations.length === 0 && !createConversation.isPending) {
        createConversation.mutate(
          { data: { title: "ARIA Session" } },
          {
            onSuccess: (newConv) => {
              setActiveConversationId(newConv.id);
              queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
            }
          }
        );
      } else if (conversations.length > 0 && !activeConversationId) {
        setActiveConversationId(conversations[0].id);
      }
    }
  }, [conversations, loadingConversations, activeConversationId, createConversation.isPending, queryClient]);

  // Sync messages
  useEffect(() => {
    if (conversationData?.messages) {
      setTranscripts(conversationData.messages.map(m => ({
        id: m.id.toString(),
        role: m.role,
        content: m.content
      })));
    }
  }, [conversationData]);

  // Reset state when streaming completes
  useEffect(() => {
    if (!stream.isStreaming && ariaState === "speaking") {
      setAriaState("idle");
      setTempTranscript("");
      if (activeConversationId) {
        queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
      }
    }
  }, [stream.isStreaming, ariaState, activeConversationId, queryClient]);

  // Handle push-to-talk
  const handlePointerDown = async () => {
    if (!activeConversationId) return;
    setIsPressing(true);
    setAriaState("listening");
    await recorder.startRecording();
  };

  const handlePointerUp = async () => {
    if (!isPressing || !activeConversationId) return;
    setIsPressing(false);
    setAriaState("processing");
    
    const blob = await recorder.stopRecording();
    if (blob) {
      await stream.streamVoiceResponse(
        `/api/openai/conversations/${activeConversationId}/voice-messages`,
        blob
      );
    } else {
      setAriaState("idle");
    }
  };

  const handleNewConversation = () => {
    createConversation.mutate(
      { data: { title: `ARIA Session ${conversations ? conversations.length + 1 : 1}` } },
      {
        onSuccess: (newConv) => {
          setActiveConversationId(newConv.id);
          queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
          if (window.innerWidth < 768) setSidebarOpen(false);
        }
      }
    );
  };

  const handleDeleteConversation = (id: number) => {
    deleteConversation.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
          if (activeConversationId === id) {
            setActiveConversationId(null);
          }
        }
      }
    );
  };

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [transcripts]);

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
          <Button variant="ghost" size="icon" onClick={handleNewConversation} disabled={createConversation.isPending}>
            <MessageSquarePlus className="w-5 h-5 text-primary" />
          </Button>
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
                onClick={(e) => { e.stopPropagation(); handleDeleteConversation(conv.id); }}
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
          <Button 
            variant="ghost" 
            size="icon" 
            className="md:hidden" 
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            <Menu className="w-6 h-6" />
          </Button>
          <div className="ml-auto font-mono text-xs uppercase tracking-[0.2em] text-primary/70">
            {ariaState === "idle" && "READY"}
            {ariaState === "listening" && "LISTENING..."}
            {ariaState === "processing" && "THINKING..."}
            {ariaState === "speaking" && "SPEAKING"}
          </div>
        </header>

        {/* Central Orb Area */}
        <div className="flex-1 flex items-center justify-center relative">
          <Orb state={ariaState} />
        </div>

        {/* Transcript Area */}
        <div className="h-48 md:h-64 overflow-y-auto p-4 md:p-8 space-y-4 bg-gradient-to-t from-background via-background to-transparent absolute bottom-32 inset-x-0 z-0 mask-image:linear-gradient(to_bottom,transparent,black_20%)">
          {transcripts.map((msg) => (
            <div 
              key={msg.id} 
              className={cn(
                "max-w-2xl mx-auto flex flex-col",
                msg.role === "user" ? "items-end" : "items-start"
              )}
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
          {tempTranscript && (
            <div className="max-w-2xl mx-auto flex flex-col items-start">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1 font-mono">
                Aria
              </span>
              <div className="p-3 rounded-lg text-sm md:text-base max-w-[85%] bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light animate-pulse">
                {tempTranscript}
              </div>
            </div>
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Push to talk button */}
        <div className="absolute bottom-8 inset-x-0 flex justify-center z-20">
          <button
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onContextMenu={(e) => e.preventDefault()}
            disabled={!activeConversationId || stream.isStreaming || ariaState === "processing"}
            className={cn(
              "w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 outline-none select-none touch-none",
              isPressing 
                ? "bg-primary text-background scale-95 shadow-[0_0_30px_rgba(0,255,255,0.6)]" 
                : "bg-card text-primary border-2 border-primary/50 hover:border-primary hover:bg-primary/10 shadow-lg",
              (!activeConversationId || ariaState === "processing" || stream.isStreaming) && "opacity-50 cursor-not-allowed grayscale"
            )}
          >
            <Mic className={cn("w-8 h-8 transition-transform", isPressing && "scale-110")} />
          </button>
        </div>
      </div>
    </div>
  );
}
