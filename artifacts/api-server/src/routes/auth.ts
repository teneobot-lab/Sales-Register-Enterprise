import { Router } from "express";
import { db, usersTable, branchesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { requireAuth, signToken, type AuthRequest } from "../middlewares/auth";

const router = Router();

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: "Email and password required" });
    return;
  }
  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    if (!user || !user.isActive) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }
    const isPlaintext = !user.passwordHash.startsWith("$2");
    const valid = isPlaintext
      ? user.passwordHash === password
      : await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }
    if (isPlaintext) {
      const hashed = await bcrypt.hash(password, 10);
      await db.update(usersTable).set({ passwordHash: hashed }).where(eq(usersTable.id, user.id));
    }
    const token = signToken(user.id);
    const { passwordHash: _, ...safeUser } = user;
    let branchName: string | null = null;
    if (user.branchId) {
      const [branch] = await db.select({ name: branchesTable.name }).from(branchesTable).where(eq(branchesTable.id, user.branchId)).limit(1);
      branchName = branch?.name ?? null;
    }
    res.json({ token, user: { ...safeUser, branchName } });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

router.post("/logout", (_req, res) => {
  res.json({ ok: true });
});

router.get("/me", requireAuth, async (req: AuthRequest, res) => {
  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.id)).limit(1);
    if (!user) { res.status(404).json({ error: "Not found" }); return; }
    const { passwordHash: _, ...safeUser } = user;
    let branchName: string | null = null;
    if (user.branchId) {
      const [branch] = await db.select({ name: branchesTable.name }).from(branchesTable).where(eq(branchesTable.id, user.branchId)).limit(1);
      branchName = branch?.name ?? null;
    }
    res.json({ ...safeUser, branchName });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
