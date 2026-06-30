import { useState, useEffect, useRef } from "react";
import "@/styles/aria-display.css";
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
import {
  Mic,
  MessageSquarePlus,
  Trash2,
  Menu,
  Search,
  Send,
  Globe,
  X,
  Brain,
  LayoutDashboard,
  Smile,
  ImagePlus,
  Volume2,
  VolumeX,
  Ear,
  EarOff,
  Newspaper,
  Clock,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  Sun,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudFog,
  CloudSun,
} from "lucide-react";
import { useWakeWord } from "@/lib/use-wake-word";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MemoriesPanel } from "@/components/memories-panel";

type AriaState = "idle" | "listening" | "processing" | "speaking";

type Freshness = "live" | "delayed" | "closed";

interface StockQuote {
  symbol: string;
  name: string;
  exchange: string | null;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  currency: string;
  dayLow: number | null;
  dayHigh: number | null;
  asOf: string;
  asOfLabel: string;
  freshness: Freshness;
  spark: number[];
}
interface StockCard {
  kind: "stock";
  quotes: StockQuote[];
  market: { label: string; symbol: string; changePct: number }[];
}
interface NewsCard {
  kind: "news";
  answer: string;
  items: { title: string; source: string; url: string; snippet: string }[];
}
interface WeatherCard {
  kind: "weather";
  place: string;
  periods: { name: string; temperature: number; unit: string; shortForecast: string }[];
}
type ContextCard = StockCard | NewsCard | WeatherCard;

interface TickerItem {
  label: string;
  symbol: string;
  price: number;
  changePct: number;
  currency: string;
}
interface CurrentConditions {
  place: string | null;
  temperature: number;
  unit: string;
  condition: string;
  code: number;
}

type AriaMood = "calm" | "focused" | "curious" | "playful" | "concerned" | "excited";

// Each mood maps to an accent the orb expresses (glow + rings). "calm" is the
// default cyan; the others tint ARIA's presence to match her inner state.
const MOOD_ACCENT: Record<AriaMood, string> = {
  calm: "34, 211, 238", // cyan
  focused: "59, 130, 246", // blue
  curious: "167, 139, 250", // violet
  playful: "244, 114, 182", // pink
  concerned: "245, 158, 11", // amber
  excited: "52, 211, 153", // emerald
};

interface ProactiveInsight {
  id: string;
  kind: "market" | "weather";
  severity: "notable" | "alert";
  title: string;
  detail: string;
  prompt: string;
}

const URL_RE = /(https?:\/\/[^\s<>()]+)/g;

function renderWithLinks(text: string) {
  return text.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return <span key={i}>{part}</span>;
    const trailing = part.match(/[.,!?;:'"]+$/)?.[0] ?? "";
    const url = trailing ? part.slice(0, -trailing.length) : part;
    return (
      <span key={i}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline break-all text-primary hover:opacity-80"
        >
          {url}
        </a>
        {trailing}
      </span>
    );
  });
}

function weatherIcon(code: number, className: string) {
  if (code === 0) return <Sun className={className} />;
  if (code === 1) return <CloudSun className={className} />;
  if (code === 2 || code === 3) return <Cloud className={className} />;
  if (code === 45 || code === 48) return <CloudFog className={className} />;
  if (code >= 71 && code <= 77) return <CloudSnow className={className} />;
  if (code === 85 || code === 86) return <CloudSnow className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  if (code >= 51 && code <= 82) return <CloudRain className={className} />;
  return <Cloud className={className} />;
}

function Sparkline({ points, positive }: { points: number[]; positive: boolean }) {
  if (!points || points.length < 2) return null;
  const w = 140;
  const h = 40;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = h - ((p - min) / range) * (h - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const color = positive ? "#34d399" : "#fb7185";
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="overflow-visible">
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const FRESHNESS_STYLES: Record<Freshness, string> = {
  live: "text-emerald-400 border-emerald-400/30 bg-emerald-400/10",
  delayed: "text-amber-400 border-amber-400/30 bg-amber-400/10",
  closed: "text-slate-400 border-slate-400/20 bg-slate-400/10",
};

function StockCardView({ card }: { card: StockCard }) {
  return (
    <div className="aria-glass aria-rise p-5 flex flex-col gap-4">
      <div className="flex items-center gap-2 px-1">
        <TrendingUp className="w-4 h-4 text-primary" />
        <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Markets</span>
      </div>
      {card.quotes.map((q) => {
        const up = q.change >= 0;
        const sign = up ? "+" : "";
        return (
          <div key={q.symbol} className="flex flex-col gap-2 border-b border-white/5 last:border-0 pb-4 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground truncate">{q.name}</div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  {q.symbol}
                  {q.exchange ? ` · ${q.exchange}` : ""}
                </div>
              </div>
              <span
                className={cn(
                  "shrink-0 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border",
                  FRESHNESS_STYLES[q.freshness]
                )}
              >
                {q.freshness}
              </span>
            </div>
            <div className="flex items-end justify-between gap-3">
              <div className="text-3xl font-light text-foreground tabular-nums">
                {q.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                <span className="text-sm text-muted-foreground ml-1.5">{q.currency}</span>
              </div>
              <div className={cn("text-sm font-medium tabular-nums text-right", up ? "text-emerald-400" : "text-rose-400")}>
                <div className="flex items-center justify-end gap-1">
                  {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {sign}
                  {q.change.toFixed(2)}
                </div>
                <div>
                  {sign}
                  {q.changePct.toFixed(2)}%
                </div>
              </div>
            </div>
            <Sparkline points={q.spark} positive={up} />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{q.asOfLabel}</span>
              {q.dayLow != null && q.dayHigh != null && (
                <span className="tabular-nums">
                  Day {q.dayLow.toFixed(2)}–{q.dayHigh.toFixed(2)}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {card.market.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {card.market.map((m) => {
            const up = m.changePct >= 0;
            return (
              <div
                key={m.symbol}
                className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border border-white/5 bg-white/[0.02]"
              >
                <span className="text-muted-foreground">{m.label}</span>
                <span className={cn("tabular-nums", up ? "text-emerald-400" : "text-rose-400")}>
                  {up ? "+" : ""}
                  {m.changePct.toFixed(2)}%
                </span>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
        Quotes shown with their freshness. Informational only — not financial advice.
      </p>
    </div>
  );
}

function NewsCardView({ card }: { card: NewsCard }) {
  return (
    <div className="aria-glass aria-rise p-5 flex flex-col gap-3">
      <div className="flex items-center gap-2 px-1">
        <Newspaper className="w-4 h-4 text-primary" />
        <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Top Stories</span>
      </div>
      <div className="flex flex-col gap-2.5">
        {card.items.map((item, i) => (
          <a
            key={i}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block p-3.5 rounded-xl border border-white/[0.04] bg-white/[0.02] hover:bg-primary/5 hover:border-primary/20 transition-all group"
          >
            <div className="flex items-center gap-2 mb-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
              <span className="text-foreground/80 truncate">{item.source}</span>
              <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity" />
            </div>
            <h4 className="text-[14px] font-medium text-foreground leading-snug mb-1 group-hover:text-primary transition-colors">
              {item.title}
            </h4>
            {item.snippet && (
              <p className="text-[13px] text-muted-foreground font-light line-clamp-2 leading-relaxed">{item.snippet}</p>
            )}
          </a>
        ))}
      </div>
    </div>
  );
}

function WeatherCardView({ card }: { card: WeatherCard }) {
  return (
    <div className="aria-glass aria-rise p-5 flex flex-col gap-3">
      <div className="flex items-center gap-2 px-1">
        <CloudSun className="w-4 h-4 text-primary" />
        <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground truncate">{card.place}</span>
      </div>
      <div className="flex flex-col gap-2">
        {card.periods.map((p, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-white/[0.04] bg-white/[0.02]"
          >
            <div className="min-w-0">
              <div className="text-sm text-foreground">{p.name}</div>
              <div className="text-[12px] text-muted-foreground truncate">{p.shortForecast}</div>
            </div>
            <div className="text-xl font-light text-foreground tabular-nums shrink-0">
              {p.temperature}°{p.unit}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CardPanel({ cards }: { cards: ContextCard[] }) {
  return (
    <div className="flex flex-col gap-4">
      {cards.map((card, i) => {
        if (card.kind === "stock") return <StockCardView key={i} card={card} />;
        if (card.kind === "news") return <NewsCardView key={i} card={card} />;
        return <WeatherCardView key={i} card={card} />;
      })}
    </div>
  );
}

export default function Home() {
  const queryClient = useQueryClient();
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [memoriesOpen, setMemoriesOpen] = useState(false);
  const [designerOpen, setDesignerOpen] = useState(false);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(DEFAULT_AVATAR_CONFIG);
  const [transcripts, setTranscripts] = useState<
    { role: string; content: string; id: string; imageUrl?: string | null }[]
  >([]);

  // Real-time voice state
  const [ariaState, setAriaState] = useState<AriaState>("idle");
  const [isPressing, setIsPressing] = useState(false);
  const [tempTranscript, setTempTranscript] = useState("");

  // Text input state
  const [textInput, setTextInput] = useState("");
  const [isStreamingText, setIsStreamingText] = useState(false);
  const [streamedTextResponse, setStreamedTextResponse] = useState("");
  const [isSpeakingText, setIsSpeakingText] = useState(false);
  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("aria-muted") === "true";
  });

  // Hands-free "Hey ARIA" wake-word state
  const [wakeEnabled, setWakeEnabled] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("aria-wake") === "true";
  });
  const [wakeCapturing, setWakeCapturing] = useState(false);

  // Image-edit state
  const [attachedImage, setAttachedImage] = useState<{ dataUrl: string; mime: string } | null>(null);
  const [isEditingImage, setIsEditingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchMutation = useWebSearch();
  const [searchResults, setSearchResults] = useState<{ query: string; answer: string; sources: any[] } | null>(null);

  // Contextual cards (stock / news / weather) surfaced by the current answer.
  const [cards, setCards] = useState<ContextCard[]>([]);

  // Ambient display state: live clock, market ticker, and corner weather.
  const [now, setNow] = useState(() => new Date());
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [corner, setCorner] = useState<CurrentConditions | null>(null);

  // Synthetic-intelligence state: ARIA's current mood, her live "thinking"
  // traces while composing a reply, and proactive insights she surfaces on her
  // own from live data when idle.
  const [mood, setMood] = useState<AriaMood>("calm");
  const [thoughts, setThoughts] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [insight, setInsight] = useState<ProactiveInsight | null>(null);
  const dismissedInsights = useRef<Set<string>>(new Set());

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

  // Live clock for the persistent corner.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Live market ticker for the idle ambient state — refreshed periodically.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/aria/ambient/ticker");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.items)) setTicker(data.items);
      } catch {
        /* ambient data is best-effort */
      }
    };
    load();
    const t = setInterval(load, 60000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  // Live local weather for the corner, using the browser's location. Silent
  // no-op if the user declines permission — we never fake a forecast.
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          setCoords({ lat: latitude, lon: longitude });
          const res = await fetch(`/api/aria/ambient/weather?lat=${latitude}&lon=${longitude}`);
          if (!res.ok) return;
          const data = await res.json();
          setCorner(data);
        } catch {
          /* best-effort */
        }
      },
      () => {
        /* permission denied — corner simply shows time only */
      },
      { timeout: 8000, maximumAge: 600000 }
    );
  }, []);

  // Proactive insights: while ARIA is idle, periodically ask the backend whether
  // anything in the live market/weather data is genuinely noteworthy, and if so
  // surface the most important one she hasn't already shown. Honest data only —
  // the backend returns nothing when nothing is actually moving.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (ariaState !== "idle") return;
      try {
        const q = coords ? `?lat=${coords.lat}&lon=${coords.lon}` : "";
        const res = await fetch(`/api/aria/ambient/insights${q}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data.insights)) return;
        const next = (data.insights as ProactiveInsight[]).find((i) => !dismissedInsights.current.has(i.id)) ?? null;
        // Replace the shown insight, or clear it entirely when nothing is
        // noteworthy anymore — so a stale alert never lingers after conditions normalize.
        setInsight((cur) => (cur && next && cur.id === next.id ? cur : next));
      } catch {
        /* best-effort */
      }
    };
    load();
    const t = setInterval(load, 180000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [coords, ariaState]);

  const askAboutInsight = (i: ProactiveInsight) => {
    dismissedInsights.current.add(i.id);
    setInsight(null);
    void sendTextMessage(i.prompt);
  };

  const dismissInsight = (i: ProactiveInsight) => {
    dismissedInsights.current.add(i.id);
    setInsight(null);
  };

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
          imageUrl: m.imageUrl,
        }))
      );
    }
  }, [conversationData]);

  // Reset state when streaming completes
  useEffect(() => {
    if (!isVoiceActive && ariaState === "speaking" && !isStreamingText && !isSpeakingText) {
      setAriaState("idle");
      setTempTranscript("");
      if (activeConversationId) {
        queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
      }
    }
  }, [isVoiceActive, ariaState, activeConversationId, queryClient, isStreamingText, isSpeakingText]);

  // Handle push-to-talk
  const handlePointerDown = async () => {
    if (!activeConversationId || ariaState !== "idle" || isSpeakingText) return;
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
          setCards([]);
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

  const sendTextMessage = async (override?: string) => {
    const message = (override ?? textInput).trim();
    if (!message || !activeConversationId || isStreamingText || ariaState !== "idle") return;

    if (!override) setTextInput("");
    // Unlock audio playback within this user gesture so ARIA can speak the reply.
    void stream.prepareAudio();
    setAriaState("processing");
    setIsStreamingText(true);
    setStreamedTextResponse("");
    setCards([]);
    setThoughts([]);
    setInsight(null);

    // Optimistically add user message
    const optimisticId = Date.now().toString();
    setTranscripts((prev) => [...prev, { role: "user", content: message, id: optimisticId }]);

    let assistantText = "";
    try {
      const res = await fetch(`/api/aria/conversations/${activeConversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: message }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`Request failed (${res.status})`);
      }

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
            if (typeof parsed.mood === "string") {
              setMood(parsed.mood as AriaMood);
            }
            if (typeof parsed.thought === "string") {
              // An empty thought signals the answer is beginning — clear the layer.
              setThoughts((prev) => (parsed.thought ? [...prev, parsed.thought] : []));
            }
            if (parsed.card) {
              setCards((prev) => [...prev, parsed.card as ContextCard]);
            }
            if (parsed.content) {
              if (assistantText === "") setAriaState("speaking");
              assistantText += parsed.content;
              setStreamedTextResponse((prev) => prev + parsed.content);
            }
          } catch {}
        }
      }
    } catch (e) {
      console.error("Text stream error:", e);
    } finally {
      setIsStreamingText(false);
      setStreamedTextResponse("");
      queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
    }

    // Speak the reply aloud unless muted. The reset effect returns ARIA to idle once playback ends.
    if (assistantText.trim() && !isMuted) {
      setIsSpeakingText(true);
      try {
        await stream.streamSpeech(`/api/aria/conversations/${activeConversationId}/speak`, assistantText);
      } catch (e) {
        console.error("Speech error:", e);
      } finally {
        setIsSpeakingText(false);
      }
    } else {
      setAriaState("idle");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setAttachedImage({ dataUrl: reader.result as string, mime: file.type });
    reader.readAsDataURL(file);
  };

  const sendImageEdit = async () => {
    if (!attachedImage || !textInput.trim() || !activeConversationId || isEditingImage || ariaState !== "idle")
      return;

    const promptText = textInput;
    const img = attachedImage;
    setTextInput("");
    setAttachedImage(null);
    setIsEditingImage(true);
    setAriaState("processing");

    const optimisticId = Date.now().toString();
    setTranscripts((prev) => [
      ...prev,
      { role: "user", content: promptText, id: optimisticId, imageUrl: img.dataUrl },
    ]);

    try {
      const res = await fetch(`/api/aria/conversations/${activeConversationId}/image-edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptText, image: img.dataUrl }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json();
      setTranscripts((prev) => [
        ...prev,
        { role: "assistant", content: "Here's the edited image.", id: `${optimisticId}-a`, imageUrl: data.imageUrl },
      ]);
    } catch (e) {
      console.error("Image edit error:", e);
      setTranscripts((prev) => [
        ...prev,
        { role: "assistant", content: "I couldn't edit that image. Please try again.", id: `${optimisticId}-err` },
      ]);
    } finally {
      setIsEditingImage(false);
      setAriaState("idle");
      queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
    }
  };

  const handleSend = () => {
    if (attachedImage) {
      void sendImageEdit();
    } else {
      void sendTextMessage();
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("aria-muted", String(next));
      }
      return next;
    });
  };

  const toggleWake = () => {
    setWakeEnabled((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("aria-wake", String(next));
      }
      if (next) {
        // Unlock audio playback inside this trusted click so ARIA can speak its
        // reply later — wake-word triggers are not user gestures themselves.
        void stream.prepareAudio();
      } else {
        setWakeCapturing(false);
      }
      return next;
    });
  };

  // "Hey ARIA" hands-free activation. Pauses while ARIA is busy so it never hears
  // its own voice, then resumes listening for the wake word once idle again.
  const wake = useWakeWord({
    enabled: wakeEnabled && !!activeConversationId,
    paused: ariaState !== "idle",
    onWakeDetected: () => setWakeCapturing(true),
    onWake: (command) => {
      setWakeCapturing(false);
      void sendTextMessage(command);
    },
    onCaptureEnd: () => setWakeCapturing(false),
    onError: (err) => {
      console.error("Wake word error:", err);
      // Permission/hardware failures are terminal — turn the feature off so the
      // UI stops claiming it's listening and the user can re-enable after fixing.
      if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
        setWakeEnabled(false);
        setWakeCapturing(false);
        if (typeof window !== "undefined") {
          window.localStorage.setItem("aria-wake", "false");
        }
      }
    },
  });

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

  const statusLabel =
    ariaState === "listening"
      ? "Listening"
      : ariaState === "processing"
        ? "Thinking"
        : ariaState === "speaking"
          ? "Speaking"
          : wakeCapturing
            ? "Listening"
            : wakeEnabled
              ? "Say “Hey ARIA”"
              : "Ready";

  const hasActivity =
    transcripts.length > 0 || isStreamingText || isEditingImage || !!tempTranscript || ariaState !== "idle";
  const isIdle = !hasActivity;
  const timeLabel = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const dateLabel = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

  return (
    <div className="flex h-[100dvh] w-full bg-[#050c11] text-foreground overflow-hidden font-sans">
      {/* Sidebar */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-[#0a0f14] border-r border-white/10 transform transition-transform duration-300 ease-in-out flex flex-col",
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          "md:relative"
        )}
      >
        <div className="p-4 border-b border-white/10 flex justify-between items-center">
          <h2 className="text-sm font-medium text-primary tracking-[0.2em] uppercase">Sessions</h2>
          <Button variant="ghost" size="icon" onClick={handleNewConversation} disabled={isCreating}>
            <MessageSquarePlus className="w-5 h-5 text-primary" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations?.map((conv) => (
            <div
              key={conv.id}
              className={cn(
                "group flex items-center justify-between p-3 rounded-md cursor-pointer transition-colors text-sm",
                activeConversationId === conv.id ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-white/5"
              )}
              onClick={() => {
                setActiveConversationId(conv.id);
                setCards([]);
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
      <div className="flex-1 flex flex-col relative h-full min-w-0">
        <div className="aria-ambient-glow" />

        {/* Top Bar */}
        <header className="relative z-20 flex justify-between items-start p-5 md:p-7 shrink-0">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="md:hidden -ml-2" onClick={() => setSidebarOpen(!sidebarOpen)}>
              <Menu className="w-6 h-6" />
            </Button>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "w-2 h-2 rounded-full bg-primary shadow-[0_0_8px_var(--color-primary,#22d3ee)]",
                  (ariaState !== "idle" || wakeCapturing) && "animate-pulse"
                )}
              />
              <span className="text-xs uppercase tracking-[0.2em] text-primary font-medium">{statusLabel}</span>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex flex-col items-end gap-1.5">
              <div className="text-xl md:text-2xl font-light text-foreground tabular-nums leading-none">{timeLabel}</div>
              <div className="text-xs text-muted-foreground font-light">{dateLabel}</div>
              {corner && (
                <div className="flex items-center gap-2 mt-1 px-3 py-1.5 rounded-full border border-white/10 bg-[rgba(10,15,20,0.5)] backdrop-blur-md">
                  {weatherIcon(corner.code, "w-4 h-4 text-primary")}
                  <span className="text-xs text-foreground">
                    {corner.place ? `${corner.place} · ` : ""}
                    {Math.round(corner.temperature)}°{corner.unit} · {corner.condition}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center">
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
          </div>
        </header>

        {/* Stage */}
        <div className="relative z-10 flex-1 flex flex-col lg:flex-row gap-6 px-5 md:px-10 pb-40 overflow-hidden">
          {/* Left: orb + transcript */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Orb */}
            <div className={cn("flex justify-center shrink-0 transition-all duration-700", isIdle ? "pt-10 md:pt-16" : "pt-2")}>
              <div
                className={cn(
                  "relative transition-transform duration-700 ease-out origin-top",
                  isIdle ? "scale-100" : "scale-[0.55]"
                )}
                style={{ ["--aria-accent" as string]: MOOD_ACCENT[mood] }}
              >
                <div className="aria-orb-glow" />
                <div className="aria-orb-ring" />
                <div className="aria-orb-ring-2" />
                <button
                  onClick={() => setDesignerOpen(true)}
                  title="Design ARIA's look"
                  className="group relative rounded-full focus:outline-none"
                >
                  <AriaAvatar state={ariaState} config={avatarConfig} />
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-[10px] uppercase tracking-widest text-primary/80 bg-[#0a0f14]/80 backdrop-blur px-2 py-1 rounded-full border border-primary/20 flex items-center gap-1 whitespace-nowrap">
                    <Smile className="w-3 h-3" /> Customize
                  </span>
                </button>
              </div>
            </div>

            {/* Ambient awareness: ARIA's live thinking traces while she composes. */}
            {ariaState === "processing" && thoughts.length > 0 && (
              <div className="flex flex-col items-center gap-1.5 mt-4 shrink-0" aria-live="polite">
                {thoughts.slice(-4).map((t, i, arr) => (
                  <div
                    key={`${t}-${i}`}
                    className="aria-thought flex items-center gap-2 text-xs tracking-wide text-primary/70"
                    style={{ opacity: 0.35 + (i / Math.max(arr.length - 1, 1)) * 0.65 }}
                  >
                    <span className="aria-thought-dot" />
                    {t}
                  </div>
                ))}
              </div>
            )}

            {isIdle ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 aria-rise">
                <h1 className="text-2xl md:text-3xl font-light text-foreground/90">How can I help?</h1>
                <p className="text-sm text-muted-foreground max-w-md font-light">
                  Ask about markets, the news, the weather, or anything on your mind — by voice or text.
                </p>

                {insight && (
                  <div className="aria-insight mt-4 w-full max-w-md text-left rounded-xl border border-primary/25 bg-primary/[0.06] backdrop-blur px-4 py-3">
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 rounded-full p-1.5",
                          insight.severity === "alert" ? "bg-amber-400/15 text-amber-300" : "bg-primary/15 text-primary"
                        )}
                      >
                        {insight.kind === "market" ? (
                          <TrendingUp className="w-4 h-4" />
                        ) : (
                          <Cloud className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-primary/70">
                          <Brain className="w-3 h-3" /> ARIA noticed
                        </div>
                        <div className="text-sm font-medium text-foreground/90 mt-0.5">{insight.title}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{insight.detail}</div>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            onClick={() => askAboutInsight(insight)}
                            disabled={!activeConversationId || ariaState !== "idle"}
                            className="text-xs px-3 py-1 rounded-full bg-primary/15 text-primary hover:bg-primary/25 transition-colors disabled:opacity-40"
                          >
                            Tell me more
                          </button>
                          <button
                            onClick={() => dismissInsight(insight)}
                            className="text-xs px-2 py-1 rounded-full text-muted-foreground hover:text-foreground transition-colors"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto pt-4 space-y-4 min-h-0">
                {searchResults && (
                  <div className="max-w-2xl mx-auto mb-2 p-4 rounded-lg bg-primary/5 border border-primary/20">
                    <div className="flex items-center gap-2 text-xs text-primary mb-2 uppercase tracking-widest">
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
                            className="text-[10px] truncate max-w-[200px] px-2 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                          >
                            {s.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {searchMutation.isPending && (
                  <div className="max-w-2xl mx-auto mb-2 flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-widest">
                    <Search className="w-4 h-4 animate-spin" /> Searching the web...
                  </div>
                )}

                {transcripts.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn("max-w-2xl mx-auto flex flex-col", msg.role === "user" ? "items-end" : "items-start")}
                  >
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                      {msg.role === "user" ? "You" : "Aria"}
                    </span>
                    <div
                      className={cn(
                        "p-3 rounded-2xl text-sm md:text-base max-w-[85%] font-light",
                        msg.role === "user"
                          ? "bg-white/5 text-foreground rounded-tr-none"
                          : "bg-primary/10 text-primary border border-primary/20 rounded-tl-none"
                      )}
                    >
                      {msg.content && (
                        <div className="whitespace-pre-wrap break-words">{renderWithLinks(msg.content)}</div>
                      )}
                      {msg.imageUrl && (
                        <img
                          src={msg.imageUrl}
                          alt="Shared with ARIA"
                          className="mt-2 rounded-md max-w-full max-h-72 object-contain"
                        />
                      )}
                    </div>
                  </div>
                ))}

                {isStreamingText && streamedTextResponse && (
                  <div className="max-w-2xl mx-auto flex flex-col items-start">
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Aria</span>
                    <div className="p-3 rounded-2xl text-sm md:text-base max-w-[85%] bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light">
                      {streamedTextResponse}
                    </div>
                  </div>
                )}

                {isEditingImage && (
                  <div className="max-w-2xl mx-auto flex flex-col items-start">
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Aria</span>
                    <div className="p-3 rounded-2xl text-sm md:text-base max-w-[85%] bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light animate-pulse">
                      Editing your image…
                    </div>
                  </div>
                )}

                {tempTranscript && (
                  <div className="max-w-2xl mx-auto flex flex-col items-start">
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Aria</span>
                    <div className="p-3 rounded-2xl text-sm md:text-base max-w-[85%] bg-primary/10 text-primary border border-primary/20 rounded-tl-none font-light animate-pulse">
                      {tempTranscript}
                    </div>
                  </div>
                )}

                {/* Cards inline on small screens */}
                {cards.length > 0 && (
                  <div className="lg:hidden max-w-2xl mx-auto pt-2">
                    <CardPanel cards={cards} />
                  </div>
                )}

                <div ref={transcriptEndRef} className="h-4" />
              </div>
            )}
          </div>

          {/* Right: contextual card panel (desktop) */}
          {cards.length > 0 && (
            <aside className="hidden lg:block w-[400px] shrink-0 overflow-y-auto pt-4">
              <CardPanel cards={cards} />
            </aside>
          )}
        </div>

        {/* Idle ambient ticker */}
        {isIdle && ticker.length > 0 && (
          <div className="absolute bottom-28 inset-x-0 z-10">
            <div className="aria-ticker-wrap py-2">
              <div className="aria-ticker-track">
                {[...ticker, ...ticker].map((t, i) => {
                  const up = t.changePct >= 0;
                  return (
                    <span key={i} className="inline-flex items-center gap-2 px-6 text-sm">
                      <span className="text-muted-foreground">{t.label}</span>
                      <span className="text-foreground tabular-nums">
                        {t.price.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                      <span className={cn("tabular-nums", up ? "text-emerald-400" : "text-rose-400")}>
                        {up ? "+" : ""}
                        {t.changePct.toFixed(2)}%
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}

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
                className="w-full bg-[#0a0f14] border border-white/10 rounded-full py-3 pl-4 pr-12 text-sm text-foreground focus:outline-none focus:border-primary/50 transition-colors shadow-lg"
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
              {attachedImage && (
                <div className="absolute -top-24 left-2 flex items-center gap-2 bg-[#0a0f14] border border-primary/30 rounded-lg p-1.5 shadow-lg">
                  <img src={attachedImage.dataUrl} alt="To edit" className="w-16 h-16 object-cover rounded" />
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    className="text-muted-foreground hover:text-destructive p-1"
                    title="Remove image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileSelect}
              />
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSend();
                }}
                disabled={!activeConversationId || ariaState !== "idle"}
                placeholder={attachedImage ? "Describe how to edit the image..." : "Message ARIA..."}
                className="w-full bg-[#0a0f14]/80 backdrop-blur border border-white/10 rounded-full py-4 pl-6 pr-40 text-sm text-foreground focus:outline-none focus:border-primary/50 focus:bg-[#0a0f14] transition-all shadow-lg disabled:opacity-50"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
                {wake.supported && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "rounded-full w-8 h-8 text-muted-foreground hover:text-primary hover:bg-primary/10",
                      wakeEnabled && "text-primary",
                      wakeEnabled && wake.listening && "animate-pulse"
                    )}
                    onClick={toggleWake}
                    title={
                      wakeEnabled
                        ? "Hands-free on — say \u201CHey ARIA\u201D. Tap to turn off."
                        : "Turn on hands-free \u201CHey ARIA\u201D wake word"
                    }
                  >
                    {wakeEnabled ? <Ear className="w-4 h-4" /> : <EarOff className="w-4 h-4" />}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "rounded-full w-8 h-8 text-muted-foreground hover:text-primary hover:bg-primary/10",
                    isMuted && "text-primary"
                  )}
                  onClick={toggleMute}
                  title={isMuted ? "Replies are muted — tap to let ARIA speak" : "ARIA speaks replies — tap to mute"}
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "rounded-full w-8 h-8 text-muted-foreground hover:text-primary hover:bg-primary/10",
                    attachedImage && "text-primary"
                  )}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={ariaState !== "idle"}
                  title="Attach an image to edit"
                >
                  <ImagePlus className="w-4 h-4" />
                </Button>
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
                  onClick={handleSend}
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
              disabled={!activeConversationId || (ariaState !== "idle" && ariaState !== "listening") || isSpeakingText}
              className={cn(
                "w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center transition-all duration-300 outline-none select-none touch-none",
                isPressing
                  ? "bg-primary text-[#050c11] scale-95 shadow-[0_0_30px_rgba(34,211,238,0.6)]"
                  : "bg-[#0a0f14] text-primary border-2 border-primary/50 hover:border-primary hover:bg-primary/10 shadow-lg",
                (!activeConversationId || (ariaState !== "idle" && ariaState !== "listening") || isSpeakingText) &&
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
