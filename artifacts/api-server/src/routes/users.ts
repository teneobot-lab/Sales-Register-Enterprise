import { Router } from "express";
import { db, usersTable, branchesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { requireAuth, requireRole } from "../middlewares/auth";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const { branchId, role } = req.query;
    const conditions = [];
    if (branchId) conditions.push(eq(usersTable.branchId, Number(branchId)));
    if (role) conditions.push(eq(usersTable.role, String(role)));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const users = await db.select({
      id: usersTable.id, name: usersTable.name, email: usersTable.email,
      role: usersTable.role, branchId: usersTable.branchId, isActive: usersTable.isActive, createdAt: usersTable.createdAt,
    }).from(usersTable).where(where).orderBy(usersTable.name);

    const branchIds = [...new Set(users.map(u => u.branchId).filter(Boolean))] as number[];
    const branches = branchIds.length
      ? await db.select({ id: branchesTable.id, name: branchesTable.name }).from(branchesTable)
          .where(sql`${branchesTable.id} = ANY(ARRAY[${sql.raw(branchIds.join(","))}]::int[])`)
      : [];
    const branchMap = new Map(branches.map(b => [b.id, b.name]));

    res.json(users.map(u => ({ ...u, branchName: u.branchId ? (branchMap.get(u.branchId) ?? null) : null })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, requireRole("owner", "manager", "super_admin"), async (req, res) => {
  try {
    const { name, email, password, role, branchId } = req.body;
    if (!name || !email || !password || !role) { res.status(400).json({ error: "Required fields missing" }); return; }
    const hashed = await bcrypt.hash(password, 10);
    const [user] = await db.insert(usersTable).values({
      name, email, passwordHash: hashed, role, branchId: branchId ? Number(branchId) : null,
    }).returning();
    const { passwordHash: _, ...safeUser } = user;
    res.status(201).json({ ...safeUser, branchName: null });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [user] = await db.select({
      id: usersTable.id, name: usersTable.name, email: usersTable.email,
      role: usersTable.role, branchId: usersTable.branchId, isActive: usersTable.isActive, createdAt: usersTable.createdAt,
    }).from(usersTable).where(eq(usersTable.id, Number(req.params.id))).limit(1);
    if (!user) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...user, branchName: null });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const allowed = ["name", "email", "role", "branchId", "isActive"];
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    if (req.body.password) {
      update.passwordHash = await bcrypt.hash(req.body.password, 10);
    }
    const [user] = await db.update(usersTable).set(update).where(eq(usersTable.id, Number(req.params.id))).returning();
    if (!user) { res.status(404).json({ error: "Not found" }); return; }
    const { passwordHash: _, ...safeUser } = user;
    res.status(200).json({ ...safeUser, branchName: null });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.delete("/:id", requireAuth, requireRole("owner", "manager", "super_admin"), async (req, res) => {
  try {
    await db.update(usersTable).set({ isActive: false }).where(eq(usersTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
