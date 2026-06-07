import { cn } from "@/lib/utils";

interface OrbProps {
  state: "idle" | "listening" | "processing" | "speaking";
  model?: "openai" | "anthropic" | "gemini";
}

export function Orb({ state, model = "openai" }: OrbProps) {
  // Define color variations per model
  const colorClasses = {
    openai: {
      bg: "bg-primary",
      processing: "bg-cyan-600",
      coreIdle: "from-primary/80 to-blue-500/80",
      coreListen: "from-primary to-cyan-400 shadow-[0_0_60px_rgba(0,255,255,0.6)]",
      coreProcess: "from-blue-600 to-primary shadow-[0_0_50px_rgba(0,150,255,0.5)]",
      coreSpeak: "from-primary to-white/90 shadow-[0_0_80px_rgba(0,255,255,0.8)]"
    },
    anthropic: {
      bg: "bg-orange-500",
      processing: "bg-orange-600",
      coreIdle: "from-orange-500/80 to-red-500/80",
      coreListen: "from-orange-500 to-amber-400 shadow-[0_0_60px_rgba(255,150,0,0.6)]",
      coreProcess: "from-red-600 to-orange-500 shadow-[0_0_50px_rgba(255,100,0,0.5)]",
      coreSpeak: "from-orange-500 to-white/90 shadow-[0_0_80px_rgba(255,150,0,0.8)]"
    },
    gemini: {
      bg: "bg-purple-500",
      processing: "bg-purple-600",
      coreIdle: "from-purple-500/80 to-indigo-500/80",
      coreListen: "from-purple-500 to-fuchsia-400 shadow-[0_0_60px_rgba(200,0,255,0.6)]",
      coreProcess: "from-indigo-600 to-purple-500 shadow-[0_0_50px_rgba(150,0,255,0.5)]",
      coreSpeak: "from-purple-500 to-white/90 shadow-[0_0_80px_rgba(200,0,255,0.8)]"
    }
  };

  const colors = colorClasses[model];

  return (
    <div className="relative flex items-center justify-center w-64 h-64">
      {/* Background ambient glow */}
      <div 
        className={cn(
          "absolute inset-0 rounded-full blur-3xl opacity-20 transition-all duration-1000",
          {
            [`${colors.bg} opacity-20 scale-100`]: state === "idle",
            [`${colors.bg} opacity-40 scale-125`]: state === "listening",
            [`${colors.processing} opacity-30 scale-110`]: state === "processing",
            [`${colors.bg} opacity-60 scale-150`]: state === "speaking",
          }
        )} 
      />
      
      {/* Core Orb */}
      <div 
        className={cn(
          "relative z-10 w-32 h-32 rounded-full transition-all duration-500 bg-gradient-to-tr",
          {
            [`${colors.coreIdle} orb-idle shadow-[0_0_40px_rgba(0,200,255,0.4)]`]: state === "idle",
            [`${colors.coreListen} orb-listen`]: state === "listening",
            [`${colors.coreProcess} orb-process`]: state === "processing",
            [`${colors.coreSpeak} orb-speak`]: state === "speaking",
          }
        )} 
      />
    </div>
  );
}