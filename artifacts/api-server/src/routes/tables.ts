import { Router } from "express";
import { db, restaurantTablesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const { branchId, status } = req.query;
    const conditions = [];
    if (branchId) conditions.push(eq(restaurantTablesTable.branchId, Number(branchId)));
    if (status) conditions.push(eq(restaurantTablesTable.status, String(status)));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const tables = await db.select().from(restaurantTablesTable).where(where).orderBy(restaurantTablesTable.name);
    res.json(tables);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { name, capacity, branchId } = req.body;
    if (!name || !branchId) { res.status(400).json({ error: "name, branchId required" }); return; }
    const [table] = await db.insert(restaurantTablesTable).values({ name, capacity: capacity ?? 4, branchId: Number(branchId) }).returning();
    res.status(201).json(table);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const { name, capacity, status, notes } = req.body;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) update.name = name;
    if (capacity !== undefined) update.capacity = capacity;
    if (status !== undefined) update.status = status;
    if (notes !== undefined) update.notes = notes;
    const [table] = await db.update(restaurantTablesTable).set(update).where(eq(restaurantTablesTable.id, Number(req.params.id))).returning();
    if (!table) { res.status(404).json({ error: "Not found" }); return; }
    res.json(table);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
