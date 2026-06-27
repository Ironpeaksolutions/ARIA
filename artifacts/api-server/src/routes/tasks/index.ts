import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import { householdTasks, type NewHouseholdTask } from "@workspace/db";
import { requireAuth } from "../../middlewares/requireAuth";

const router = Router();

const CATEGORIES = ["bills", "finance", "groceries", "maintenance", "family"];
const STATUSES = [
  "reminder",
  "prepared",
  "awaiting_approval",
  "scheduled",
  "completed",
  "needs_review",
];

function serialize(r: typeof householdTasks.$inferSelect) {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    trustStage: r.trustStage,
    status: r.status,
    amountCents: r.amountCents,
    dueAt: r.dueAt ? r.dueAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function seedTasks(userId: string): NewHouseholdTask[] {
  return [
    {
      userId,
      title: "Electric bill",
      description: "Pacific Power — monthly statement ready.",
      category: "bills",
      trustStage: 3,
      status: "awaiting_approval",
      amountCents: 14280,
      dueAt: daysFromNow(1),
    },
    {
      userId,
      title: "Internet bill",
      description: "Fios — under your $300 auto-pay limit.",
      category: "bills",
      trustStage: 4,
      status: "scheduled",
      amountCents: 8999,
      dueAt: daysFromNow(3),
    },
    {
      userId,
      title: "Water bill is unusually high",
      description: "$96 above your normal range — flagged for review.",
      category: "bills",
      trustStage: 3,
      status: "needs_review",
      amountCents: 18750,
      dueAt: daysFromNow(5),
    },
    {
      userId,
      title: "Weekly grocery order",
      description:
        "Low on milk, eggs, chicken, coffee. Based on your meal plan & pantry.",
      category: "groceries",
      trustStage: 3,
      status: "awaiting_approval",
      amountCents: 8452,
      dueAt: daysFromNow(1),
    },
    {
      userId,
      title: "Reorder dog food",
      description: "About one week of supply left.",
      category: "groceries",
      trustStage: 4,
      status: "scheduled",
      amountCents: 5499,
      dueAt: daysFromNow(2),
    },
    {
      userId,
      title: "Schedule HVAC maintenance",
      description: "Annual spring service — book a technician.",
      category: "maintenance",
      trustStage: 2,
      status: "prepared",
      amountCents: null,
      dueAt: daysFromNow(14),
    },
    {
      userId,
      title: "Vehicle registration renewal",
      description: "Renewal window is now open.",
      category: "maintenance",
      trustStage: 1,
      status: "reminder",
      amountCents: 8600,
      dueAt: daysFromNow(21),
    },
    {
      userId,
      title: "Transfer $200 to savings",
      description: "Automatic transfer every payday.",
      category: "finance",
      trustStage: 4,
      status: "scheduled",
      amountCents: 20000,
      dueAt: daysFromNow(4),
    },
    {
      userId,
      title: "Soccer practice carpool",
      description: "Your turn to drive on Thursday at 4:30 PM.",
      category: "family",
      trustStage: 1,
      status: "reminder",
      amountCents: null,
      dueAt: daysFromNow(2),
    },
  ];
}

router.get("/", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  try {
    let rows = await db
      .select()
      .from(householdTasks)
      .where(eq(householdTasks.userId, userId))
      .orderBy(householdTasks.dueAt, desc(householdTasks.createdAt));

    if (rows.length === 0) {
      await db.insert(householdTasks).values(seedTasks(userId));
      rows = await db
        .select()
        .from(householdTasks)
        .where(eq(householdTasks.userId, userId))
        .orderBy(householdTasks.dueAt, desc(householdTasks.createdAt));
    }

    return res.json(rows.map(serialize));
  } catch {
    return res.status(500).json({ error: "Failed to list tasks" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const { title, description, category, trustStage, amountCents, dueAt } =
    req.body ?? {};

  if (typeof title !== "string" || title.trim().length === 0) {
    return res.status(400).json({ error: "title is required" });
  }
  if (typeof category !== "string" || !CATEGORIES.includes(category)) {
    return res.status(400).json({ error: "invalid category" });
  }

  try {
    const inserted = await db
      .insert(householdTasks)
      .values({
        userId,
        title: title.trim(),
        description: typeof description === "string" ? description : null,
        category,
        trustStage:
          typeof trustStage === "number" && trustStage >= 1 && trustStage <= 4
            ? trustStage
            : 1,
        amountCents:
          typeof amountCents === "number" ? Math.round(amountCents) : null,
        dueAt: typeof dueAt === "string" ? new Date(dueAt) : null,
      })
      .returning();
    return res.status(201).json(serialize(inserted[0]));
  } catch {
    return res.status(500).json({ error: "Failed to create task" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });

  const { status, trustStage, dueAt, title, description, amountCents } =
    req.body ?? {};
  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (typeof status === "string") {
    if (!STATUSES.includes(status))
      return res.status(400).json({ error: "invalid status" });
    updates.status = status;
  }
  if (typeof trustStage === "number" && trustStage >= 1 && trustStage <= 4) {
    updates.trustStage = trustStage;
  }
  if (typeof dueAt === "string") updates.dueAt = new Date(dueAt);
  if (typeof title === "string") updates.title = title.trim();
  if (typeof description === "string") updates.description = description;
  if (typeof amountCents === "number")
    updates.amountCents = Math.round(amountCents);

  try {
    const updated = await db
      .update(householdTasks)
      .set(updates)
      .where(and(eq(householdTasks.id, id), eq(householdTasks.userId, userId)))
      .returning();
    if (updated.length === 0)
      return res.status(404).json({ error: "Not found" });
    return res.json(serialize(updated[0]));
  } catch {
    return res.status(500).json({ error: "Failed to update task" });
  }
});

router.delete("/:id", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  try {
    const deleted = await db
      .delete(householdTasks)
      .where(and(eq(householdTasks.id, id), eq(householdTasks.userId, userId)))
      .returning();
    if (deleted.length === 0)
      return res.status(404).json({ error: "Not found" });
    return res.status(204).end();
  } catch {
    return res.status(500).json({ error: "Failed to delete task" });
  }
});

export default router;
