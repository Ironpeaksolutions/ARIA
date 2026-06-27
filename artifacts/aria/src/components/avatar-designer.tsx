import { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { AVATAR_FACES, type AvatarConfig } from "@/lib/avatar";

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

  if (!open) return null;

  const selected = AVATAR_FACES.find((f) => f.id === draft.faceId) ?? AVATAR_FACES[0];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card/95 backdrop-blur p-4">
          <div>
            <h2 className="font-mono text-sm uppercase tracking-[0.2em] text-primary">Design ARIA</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Choose the face for your assistant.</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        <div className="p-4 md:p-6 grid md:grid-cols-[220px_1fr] gap-6">
          {/* Live preview */}
          <div className="flex flex-col items-center gap-4">
            <div className="w-44 h-44 rounded-full overflow-hidden border-2 border-primary/40 bg-background shadow-[0_0_35px_rgba(0,200,255,0.35)]">
              <img src={selected.url} alt={selected.label} className="w-full h-full object-cover" style={{ objectPosition: selected.objectPosition ?? "center" }} draggable={false} />
            </div>
            <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary/80">{selected.label}</div>
          </div>

          {/* Face gallery */}
          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Faces</label>
            <div className="mt-2 grid grid-cols-3 gap-3">
              {AVATAR_FACES.map((face) => (
                <button
                  key={face.id}
                  onClick={() => setDraft({ faceId: face.id })}
                  className={cn(
                    "group relative rounded-lg border p-1.5 transition-all",
                    draft.faceId === face.id
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50 hover:bg-muted"
                  )}
                >
                  <div className="w-full aspect-square rounded-md overflow-hidden bg-background">
                    <img src={face.url} alt={face.label} className="w-full h-full object-cover" style={{ objectPosition: face.objectPosition ?? "center" }} draggable={false} />
                  </div>
                  <span className="block mt-1 text-[9px] text-center text-muted-foreground truncate">{face.label}</span>
                  {draft.faceId === face.id && (
                    <span className="absolute top-1 right-1 bg-primary text-background rounded-full p-0.5">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
              ))}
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
