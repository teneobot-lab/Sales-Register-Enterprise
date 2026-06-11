import { Router } from "express";
import { db, branchesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const branches = await db.select().from(branchesTable).orderBy(branchesTable.name);
    res.json(branches);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { name, address, phone, email } = req.body;
    if (!name) { res.status(400).json({ error: "Name required" }); return; }
    const [branch] = await db.insert(branchesTable).values({ name, address, phone, email }).returning();
    res.status(201).json(branch);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [branch] = await db.select().from(branchesTable).where(eq(branchesTable.id, Number(req.params.id))).limit(1);
    if (!branch) { res.status(404).json({ error: "Not found" }); return; }
    res.json(branch);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const { name, address, phone, email, isActive } = req.body;
    const update: Record<string, unknown> = {};
    if (name !== undefined) update.name = name;
    if (address !== undefined) update.address = address;
    if (phone !== undefined) update.phone = phone;
    if (email !== undefined) update.email = email;
    if (isActive !== undefined) update.isActive = isActive;
    update.updatedAt = new Date();
    const [branch] = await db.update(branchesTable).set(update).where(eq(branchesTable.id, Number(req.params.id))).returning();
    if (!branch) { res.status(404).json({ error: "Not found" }); return; }
    res.json(branch);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
