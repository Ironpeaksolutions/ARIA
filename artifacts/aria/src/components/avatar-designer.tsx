import { useEffect, useMemo, useState } from "react";
import { X, Shuffle, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  AVATAR_STYLES,
  AVATAR_BACKGROUNDS,
  buildAvatarSvg,
  randomSeed,
  type AvatarConfig,
} from "@/lib/avatar";

interface AvatarDesignerProps {
  open: boolean;
  config: AvatarConfig;
  onClose: () => void;
  onSave: (config: AvatarConfig) => void;
}

export function AvatarDesigner({ open, config, onClose, onSave }: AvatarDesignerProps) {
  const [draft, setDraft] = useState<AvatarConfig>(config);

  // Re-sync the draft whenever the designer is (re)opened.
  useEffect(() => {
    if (open) setDraft(config);
  }, [open, config]);

  // Close on Escape while the designer is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const previewSvg = useMemo(() => buildAvatarSvg(draft), [draft]);

  const styleThumbs = useMemo(
    () =>
      Object.entries(AVATAR_STYLES).map(([key, entry]) => ({
        key,
        label: entry.label,
        svg: buildAvatarSvg({ ...draft, style: key }),
      })),
    [draft]
  );

  const variations = useMemo(() => {
    if (!open) return [];
    return Array.from({ length: 6 }, () => {
      const seed = randomSeed();
      return { seed, svg: buildAvatarSvg({ ...draft, seed }) };
    });
    // Regenerate the quick-pick row when the style/background changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft.style, draft.backgroundColor]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card/95 backdrop-blur p-4">
          <div>
            <h2 className="font-mono text-sm uppercase tracking-[0.2em] text-primary">Design ARIA</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Give your assistant a face that's yours.</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        <div className="p-4 md:p-6 grid md:grid-cols-[200px_1fr] gap-6">
          {/* Live preview */}
          <div className="flex flex-col items-center gap-4">
            <div
              className="w-44 h-44 rounded-full overflow-hidden border-2 border-primary/40 bg-background shadow-[0_0_35px_rgba(0,200,255,0.35)] [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: previewSvg }}
            />
            <div className="w-full">
              <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Name / Seed</label>
              <div className="mt-1 flex gap-2">
                <input
                  value={draft.seed}
                  onChange={(e) => setDraft((d) => ({ ...d, seed: e.target.value }))}
                  placeholder="Aria"
                  className="flex-1 min-w-0 bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:border-primary/50"
                />
                <Button
                  variant="outline"
                  size="icon"
                  title="Randomize"
                  onClick={() => setDraft((d) => ({ ...d, seed: randomSeed() }))}
                >
                  <Shuffle className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-6">
            {/* Style */}
            <div>
              <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Face Style</label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {styleThumbs.map((s) => (
                  <button
                    key={s.key}
                    onClick={() => setDraft((d) => ({ ...d, style: s.key }))}
                    className={cn(
                      "group relative rounded-lg border p-1.5 transition-all",
                      draft.style === s.key
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/50 hover:bg-muted"
                    )}
                  >
                    <div
                      className="w-full aspect-square rounded-md overflow-hidden bg-background [&>svg]:w-full [&>svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: s.svg }}
                    />
                    <span className="block mt-1 text-[9px] text-center text-muted-foreground truncate">{s.label}</span>
                    {draft.style === s.key && (
                      <span className="absolute top-1 right-1 bg-primary text-background rounded-full p-0.5">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Background */}
            <div>
              <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Backdrop</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {AVATAR_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.value}
                    onClick={() => setDraft((d) => ({ ...d, backgroundColor: bg.value }))}
                    title={bg.label}
                    className={cn(
                      "w-9 h-9 rounded-full border-2 transition-all flex items-center justify-center",
                      draft.backgroundColor === bg.value
                        ? "border-primary scale-110"
                        : "border-border hover:border-primary/50",
                      bg.value === "transparent" &&
                        "bg-[conic-gradient(at_center,_#334155_0deg,_#1e293b_90deg,_#334155_180deg,_#1e293b_270deg)]"
                    )}
                    style={bg.value !== "transparent" ? { backgroundColor: `#${bg.value}` } : undefined}
                  >
                    {draft.backgroundColor === bg.value && (
                      <Check className="w-3.5 h-3.5 text-primary drop-shadow" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick variations */}
            <div>
              <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Quick Looks</label>
              <div className="mt-2 grid grid-cols-6 gap-2">
                {variations.map((v, i) => (
                  <button
                    key={`${v.seed}-${i}`}
                    onClick={() => setDraft((d) => ({ ...d, seed: v.seed }))}
                    className="rounded-md overflow-hidden border border-border hover:border-primary/60 transition-colors bg-background [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: v.svg }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-card/95 backdrop-blur p-4">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            Save Face
          </Button>
        </div>
      </div>
    </div>
  );
}
