import { cn } from "@/lib/utils";

interface OrbProps {
  state: "idle" | "listening" | "processing" | "speaking";
  model?: string;
}

export function Orb({ state }: OrbProps) {
  return (
    <div className="relative flex items-center justify-center w-64 h-64">
      {/* Background ambient glow */}
      <div
        className={cn(
          "absolute inset-0 rounded-full blur-3xl opacity-20 transition-all duration-1000",
          {
            "bg-primary opacity-20 scale-100": state === "idle",
            "bg-primary opacity-40 scale-125": state === "listening",
            "bg-cyan-600 opacity-30 scale-110": state === "processing",
            "bg-primary opacity-60 scale-150": state === "speaking",
          }
        )}
      />

      {/* Core Orb */}
      <div
        className={cn(
          "relative z-10 w-32 h-32 rounded-full transition-all duration-500 bg-gradient-to-tr",
          {
            "from-primary/80 to-blue-500/80 orb-idle shadow-[0_0_40px_rgba(0,200,255,0.4)]": state === "idle",
            "from-primary to-cyan-400 orb-listen shadow-[0_0_60px_rgba(0,255,255,0.6)]": state === "listening",
            "from-blue-600 to-primary orb-process shadow-[0_0_50px_rgba(0,150,255,0.5)]": state === "processing",
            "from-primary to-white/90 orb-speak shadow-[0_0_80px_rgba(0,255,255,0.8)]": state === "speaking",
          }
        )}
      />
    </div>
  );
}
