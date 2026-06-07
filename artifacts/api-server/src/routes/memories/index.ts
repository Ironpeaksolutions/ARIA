import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { userMemories } from "@workspace/db";
import { requireAuth } from "../../middlewares/requireAuth";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  try {
    const rows = await db.select().from(userMemories).where(eq(userMemories.userId, userId)).orderBy(userMemories.createdAt);
    res.json(rows.map((r) => ({ id: r.id, content: r.content, createdAt: r.createdAt.toISOString() })));
  } catch {
    res.status(500).json({ error: "Failed to list memories" });
  }
});

router.delete("/:id", requireAuth, async (req, res) => {
  const userId = (req as any).userId as string;
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  try {
    const deleted = await db.delete(userMemories).where(and(eq(userMemories.id, id), eq(userMemories.userId, userId))).returning();
    if (deleted.length === 0) return res.status(404).json({ error: "Not found" });
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete memory" });
  }
});

export default router;
