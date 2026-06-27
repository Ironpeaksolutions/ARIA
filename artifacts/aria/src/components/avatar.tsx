import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { getFace, DEFAULT_MOUTH, type AvatarConfig } from "@/lib/avatar";

interface AvatarProps {
  state: "idle" | "listening" | "processing" | "speaking";
  config: AvatarConfig;
}

export function AriaAvatar({ state, config }: AvatarProps) {
  const face = useMemo(() => getFace(config), [config]);
  const url = face.url;
  const mouth = face.mouth ?? DEFAULT_MOUTH;

  return (
    <div className="relative flex items-center justify-center w-64 h-64">
      {/* Ambient glow behind the face */}
      <div
        className={cn(
          "absolute inset-0 rounded-full blur-3xl transition-all duration-1000",
          {
            "bg-primary opacity-20 scale-100": state === "idle",
            "bg-primary opacity-40 scale-125": state === "listening",
            "bg-cyan-600 opacity-30 scale-110": state === "processing",
            "bg-primary opacity-60 scale-150": state === "speaking",
          }
        )}
      />

      {/* Rotating accent ring (most visible while processing) */}
      <div
        className={cn(
          "absolute w-52 h-52 rounded-full border-2 border-dashed transition-opacity duration-500",
          state === "processing"
            ? "border-primary/60 opacity-100 animate-[spin_4s_linear_infinite]"
            : "border-primary/20 opacity-40"
        )}
      />

      {/* Pulsing halo ring */}
      <div
        className={cn(
          "absolute w-44 h-44 rounded-full border-2 transition-all duration-500",
          {
            "border-primary/40 shadow-[0_0_25px_rgba(0,200,255,0.3)]": state === "idle",
            "border-primary shadow-[0_0_45px_rgba(0,255,255,0.6)] animate-pulse": state === "listening",
            "border-cyan-400/70 shadow-[0_0_35px_rgba(0,180,255,0.5)]": state === "processing",
            "border-primary shadow-[0_0_60px_rgba(0,255,255,0.85)] animate-pulse": state === "speaking",
          }
        )}
      />

      {/* The face */}
      <div
        className={cn(
          "relative z-10 w-40 h-40 rounded-full overflow-hidden bg-card/60 backdrop-blur-sm transition-transform duration-500",
          state === "speaking" && "scale-105"
        )}
      >
        <img
          src={url}
          alt="ARIA"
          className="w-full h-full object-cover"
          style={{ objectPosition: face.objectPosition ?? "center" }}
          draggable={false}
        />

        {/* Animated mouth overlay — only while speaking */}
        <div
          className={cn(
            "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-200",
            state === "speaking" ? "opacity-100" : "opacity-0"
          )}
          style={{ left: mouth.left, top: mouth.top, width: mouth.width, height: mouth.height }}
        >
          <div
            className={cn(
              "w-full h-full origin-center rounded-[50%] bg-[#3a1417]/80 shadow-[inset_0_-2px_3px_rgba(0,0,0,0.5)]",
              state === "speaking" && "mouth-talk"
            )}
          >
            {/* teeth highlight */}
            <div className="absolute inset-x-1 top-0 h-1/3 rounded-[50%] bg-white/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
