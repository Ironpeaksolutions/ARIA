import { useState, useEffect, useCallback } from "react";
import { Brain, Trash2, X, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface Memory {
  id: number;
  content: string;
  createdAt: string;
}

interface MemoriesPanelProps {
  open: boolean;
  onClose: () => void;
}

export function MemoriesPanel({ open, onClose }: MemoriesPanelProps) {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchMemories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/memories");
      if (res.ok) setMemories(await res.json());
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open) fetchMemories();
  }, [open, fetchMemories]);

  const deleteMemory = async (id: number) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/memories/${id}`, { method: "DELETE" });
      if (res.ok) setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch {}
    setDeletingId(null);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden"
          onClick={onClose}
        />
      )}

      <div
        className={cn(
          "fixed inset-y-0 right-0 z-50 w-72 flex flex-col bg-card border-l border-border transform transition-transform duration-300 ease-in-out",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-mono font-bold text-primary tracking-widest uppercase">
              Memory
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-border">
          <p className="text-xs text-muted-foreground leading-relaxed">
            ARIA learns things about you as you talk. These memories carry over across every conversation.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {loading && (
            <div className="flex items-center justify-center py-10">
              <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
            </div>
          )}

          {!loading && memories.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
              <Sparkles className="w-8 h-8 text-primary/30" />
              <p className="text-xs text-muted-foreground leading-relaxed px-4">
                No memories yet. Start chatting and ARIA will start learning what matters to you.
              </p>
            </div>
          )}

          {!loading &&
            memories.map((memory) => (
              <div
                key={memory.id}
                className="group flex items-start justify-between gap-2 p-3 rounded-lg bg-muted/40 border border-border/50 hover:border-primary/20 transition-colors"
              >
                <p className="text-xs text-foreground/90 leading-relaxed flex-1">
                  {memory.content}
                </p>
                <button
                  onClick={() => deleteMemory(memory.id)}
                  disabled={deletingId === memory.id}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive flex-shrink-0 mt-0.5 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
        </div>

        {memories.length > 0 && (
          <div className="p-3 border-t border-border">
            <p className="text-[10px] text-muted-foreground/60 text-center font-mono uppercase tracking-widest">
              {memories.length} {memories.length === 1 ? "memory" : "memories"}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
