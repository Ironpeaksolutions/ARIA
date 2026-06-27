import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import {
  Receipt,
  Wallet,
  ShoppingCart,
  Wrench,
  Users,
  Check,
  Clock,
  AlertTriangle,
  Bell,
  FileText,
  ShieldCheck,
  ChevronLeft,
  Zap,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Task {
  id: number;
  title: string;
  description: string | null;
  category: string;
  trustStage: number;
  status: string;
  amountCents: number | null;
  dueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const CATEGORY_META: Record<
  string,
  { label: string; icon: typeof Receipt; color: string }
> = {
  bills: { label: "Bills", icon: Receipt, color: "text-amber-400" },
  finance: { label: "Finance", icon: Wallet, color: "text-emerald-400" },
  groceries: { label: "Groceries", icon: ShoppingCart, color: "text-cyan-400" },
  maintenance: { label: "Maintenance", icon: Wrench, color: "text-orange-400" },
  family: { label: "Family", icon: Users, color: "text-purple-400" },
};

const STAGES = [
  {
    n: 1,
    title: "Reminders",
    subtitle: "I let you know",
    icon: Bell,
    accent: "text-slate-300",
    dot: "bg-slate-400",
  },
  {
    n: 2,
    title: "Prepared",
    subtitle: "I set it up",
    icon: FileText,
    accent: "text-sky-300",
    dot: "bg-sky-400",
  },
  {
    n: 3,
    title: "Needs You",
    subtitle: "I act with approval",
    icon: ShieldCheck,
    accent: "text-cyan-300",
    dot: "bg-cyan-400",
  },
  {
    n: 4,
    title: "Automated",
    subtitle: "Trusted automation",
    icon: Zap,
    accent: "text-emerald-300",
    dot: "bg-emerald-400",
  },
] as const;

function formatAmount(cents: number | null): string | null {
  if (cents == null) return null;
  return `$${(cents / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDue(iso: string | null): string | null {
  if (!iso) return null;
  const due = new Date(iso);
  const now = new Date();
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(due) - startOfDay(now)) / 86400000);
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days}d`;
}

export default function Dashboard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await fetch("/api/tasks");
      if (res.ok) setTasks(await res.json());
    } catch {
      /* ignore */
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const patchTask = async (id: number, body: Record<string, unknown>) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const updated: Task = await res.json();
        setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      }
    } catch {
      /* ignore */
    }
    setBusyId(null);
  };

  const dismissTask = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
      if (res.ok) setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch {
      /* ignore */
    }
    setBusyId(null);
  };

  const approve = (t: Task) => patchTask(t.id, { status: "completed" });
  const snooze = (t: Task) => {
    const base = t.dueAt ? new Date(t.dueAt) : new Date();
    base.setDate(base.getDate() + 1);
    patchTask(t.id, { dueAt: base.toISOString() });
  };

  const active = tasks.filter((t) => t.status !== "completed");
  const needsYou = active.filter(
    (t) => t.status === "awaiting_approval" || t.status === "needs_review"
  ).length;
  const automated = active.filter((t) => t.status === "scheduled").length;
  const completed = tasks.filter((t) => t.status === "completed").length;

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-background text-foreground">
      {/* Header */}
      <header className="flex items-center justify-between px-5 md:px-8 py-4 border-b border-border bg-card/30 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-muted-foreground hover:text-primary transition-colors text-xs font-mono uppercase tracking-widest"
          >
            <ChevronLeft className="w-4 h-4" />
            ARIA
          </Link>
          <span className="text-border">/</span>
          <h1 className="text-sm md:text-base font-mono font-bold text-primary tracking-[0.2em] uppercase">
            Command Center
          </h1>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-primary/60">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          On duty
        </div>
      </header>

      {/* Stats */}
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-card/20">
        <Stat label="Need your call" value={needsYou} highlight />
        <Stat label="Running on auto" value={automated} />
        <Stat label="Handled" value={completed} />
      </div>

      {/* Board */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-6 h-6 text-primary animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 max-w-[1600px] mx-auto">
            {STAGES.map((stage) => {
              const stageTasks = active.filter((t) => t.trustStage === stage.n);
              const StageIcon = stage.icon;
              return (
                <div key={stage.n} className="flex flex-col gap-3">
                  <div className="flex items-center gap-2.5 px-1">
                    <span className={cn("w-2 h-2 rounded-full", stage.dot)} />
                    <StageIcon className={cn("w-4 h-4", stage.accent)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <h2 className="text-sm font-bold tracking-wide">
                          {stage.title}
                        </h2>
                        <span className="text-[10px] font-mono text-muted-foreground/60">
                          {stageTasks.length}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground/70 font-mono uppercase tracking-wider truncate">
                        Stage {stage.n} · {stage.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    {stageTasks.length === 0 && (
                      <div className="rounded-xl border border-dashed border-border/60 py-8 text-center text-xs text-muted-foreground/50 font-mono uppercase tracking-widest">
                        Clear
                      </div>
                    )}
                    {stageTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        busy={busyId === task.id}
                        onApprove={() => approve(task)}
                        onSnooze={() => snooze(task)}
                        onDismiss={() => dismissTask(task.id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div className="px-4 md:px-6 py-3 md:py-4">
      <div
        className={cn(
          "text-2xl md:text-3xl font-bold tabular-nums",
          highlight && value > 0 ? "text-primary" : "text-foreground"
        )}
      >
        {value}
      </div>
      <div className="text-[10px] md:text-xs text-muted-foreground font-mono uppercase tracking-widest">
        {label}
      </div>
    </div>
  );
}

function TaskCard({
  task,
  busy,
  onApprove,
  onSnooze,
  onDismiss,
}: {
  task: Task;
  busy: boolean;
  onApprove: () => void;
  onSnooze: () => void;
  onDismiss: () => void;
}) {
  const cat = CATEGORY_META[task.category] ?? {
    label: task.category,
    icon: FileText,
    color: "text-muted-foreground",
  };
  const CatIcon = cat.icon;
  const amount = formatAmount(task.amountCents);
  const due = formatDue(task.dueAt);
  const isReview = task.status === "needs_review";
  const needsApproval = task.status === "awaiting_approval" || isReview;
  const isScheduled = task.status === "scheduled";

  return (
    <div
      className={cn(
        "group rounded-xl border bg-card/50 backdrop-blur-sm p-4 transition-all",
        isReview
          ? "border-amber-500/40 hover:border-amber-500/60"
          : needsApproval
            ? "border-primary/30 hover:border-primary/50"
            : "border-border hover:border-border/80",
        busy && "opacity-50 pointer-events-none"
      )}
    >
      <div className="flex items-start gap-2.5 mb-2">
        <CatIcon className={cn("w-4 h-4 mt-0.5 flex-shrink-0", cat.color)} />
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold leading-snug">{task.title}</h3>
          <span className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-wider">
            {cat.label}
          </span>
        </div>
        {amount && (
          <span className="text-sm font-bold tabular-nums text-foreground/90 flex-shrink-0">
            {amount}
          </span>
        )}
      </div>

      {task.description && (
        <p className="text-xs text-muted-foreground leading-relaxed mb-3">
          {task.description}
        </p>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        {isReview && (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-amber-400">
            <AlertTriangle className="w-3 h-3" /> Review
          </span>
        )}
        {due && (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70">
            <Clock className="w-3 h-3" /> {due}
          </span>
        )}
        {isScheduled && (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-emerald-400">
            <Zap className="w-3 h-3" /> Auto
          </span>
        )}
      </div>

      {(needsApproval || isScheduled || task.trustStage <= 2) && (
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/50">
          {needsApproval ? (
            <>
              <button
                onClick={onApprove}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold py-2 hover:opacity-90 transition-opacity"
              >
                <Check className="w-3.5 h-3.5" /> Approve
              </button>
              <button
                onClick={onSnooze}
                className="rounded-lg border border-border text-muted-foreground text-xs font-medium px-3 py-2 hover:text-foreground hover:border-border/80 transition-colors"
              >
                Snooze
              </button>
            </>
          ) : isScheduled ? (
            <>
              <button
                onClick={onApprove}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 text-xs font-semibold py-2 hover:bg-emerald-500/10 transition-colors"
              >
                <Check className="w-3.5 h-3.5" /> Mark done
              </button>
              <button
                onClick={onDismiss}
                className="rounded-lg border border-border text-muted-foreground text-xs font-medium px-3 py-2 hover:text-destructive hover:border-destructive/40 transition-colors"
              >
                Pause
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onApprove}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-border text-foreground/90 text-xs font-semibold py-2 hover:border-primary/40 hover:text-primary transition-colors"
              >
                <Check className="w-3.5 h-3.5" /> Done
              </button>
              <button
                onClick={onSnooze}
                className="rounded-lg border border-border text-muted-foreground text-xs font-medium px-3 py-2 hover:text-foreground hover:border-border/80 transition-colors"
              >
                Snooze
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
