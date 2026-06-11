import { Router } from "express";
import { db, categoriesTable, productsTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const categories = await db.select().from(categoriesTable).orderBy(categoriesTable.sortOrder, categoriesTable.name);
    const counts = await db.select({ categoryId: productsTable.categoryId, cnt: count() })
      .from(productsTable).where(eq(productsTable.isActive, true)).groupBy(productsTable.categoryId);
    const countMap = new Map(counts.map(c => [c.categoryId, Number(c.cnt)]));
    res.json(categories.map(c => ({ ...c, productCount: countMap.get(c.id) ?? 0 })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { name, description, color, sortOrder } = req.body;
    if (!name) { res.status(400).json({ error: "Name required" }); return; }
    const [cat] = await db.insert(categoriesTable).values({ name, description, color, sortOrder: sortOrder ?? 0 }).returning();
    res.status(201).json({ ...cat, productCount: 0 });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [cat] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, Number(req.params.id))).limit(1);
    if (!cat) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...cat, productCount: 0 });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const { name, description, color, sortOrder, isActive } = req.body;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) update.name = name;
    if (description !== undefined) update.description = description;
    if (color !== undefined) update.color = color;
    if (sortOrder !== undefined) update.sortOrder = sortOrder;
    if (isActive !== undefined) update.isActive = isActive;
    const [cat] = await db.update(categoriesTable).set(update).where(eq(categoriesTable.id, Number(req.params.id))).returning();
    if (!cat) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...cat, productCount: 0 });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.delete("/:id", requireAuth, async (req, res) => {
  try {
    await db.delete(categoriesTable).where(eq(categoriesTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
