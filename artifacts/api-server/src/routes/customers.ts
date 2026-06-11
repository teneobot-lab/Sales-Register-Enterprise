import { Router } from "express";
import { db, customersTable, ordersTable, usersTable, branchesTable } from "@workspace/db";
import { eq, ilike, and, sql, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function inArray(column: Parameters<typeof eq>[0], ids: number[]) {
  return sql`${column} = ANY(ARRAY[${sql.raw(ids.join(",") || "0")}]::int[])`;
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const { search, tier, page = 1, limit = 20 } = req.query;
    const conditions = [];
    if (search) conditions.push(ilike(customersTable.name, `%${search}%`));
    if (tier) conditions.push(eq(customersTable.tier, String(tier)));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (Number(page) - 1) * Number(limit);
    const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(customersTable).where(where);
    const data = await db.select().from(customersTable).where(where)
      .orderBy(desc(customersTable.totalSpent)).limit(Number(limit)).offset(offset);
    res.json({ data: data.map(c => ({ ...c, totalSpent: Number(c.totalSpent) })), total: Number(total), page: Number(page), limit: Number(limit) });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { name, email, phone, address, birthDate, notes } = req.body;
    if (!name) { res.status(400).json({ error: "Name required" }); return; }
    const [customer] = await db.insert(customersTable).values({ name, email, phone, address, birthDate, notes }).returning();
    res.status(201).json({ ...customer, totalSpent: Number(customer.totalSpent) });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, Number(req.params.id))).limit(1);
    if (!customer) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...customer, totalSpent: Number(customer.totalSpent) });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const allowed = ["name","email","phone","address","birthDate","notes","isActive"];
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    const [customer] = await db.update(customersTable).set(update).where(eq(customersTable.id, Number(req.params.id))).returning();
    if (!customer) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...customer, totalSpent: Number(customer.totalSpent) });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/:id/orders", requireAuth, async (req, res) => {
  try {
    const orders = await db.select().from(ordersTable)
      .where(eq(ordersTable.customerId, Number(req.params.id)))
      .orderBy(desc(ordersTable.createdAt)).limit(20);

    const cashierIds = [...new Set(orders.map(o => o.cashierId))];
    const cashiers = cashierIds.length
      ? await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, cashierIds))
      : [];
    const cashierMap = new Map(cashiers.map(c => [c.id, c.name]));

    const branchIds = [...new Set(orders.map(o => o.branchId))];
    const branches = branchIds.length
      ? await db.select({ id: branchesTable.id, name: branchesTable.name }).from(branchesTable).where(inArray(branchesTable.id, branchIds))
      : [];
    const branchMap = new Map(branches.map(b => [b.id, b.name]));

    res.json({
      data: orders.map(o => ({
        ...o, subtotal: Number(o.subtotal), discount: Number(o.discount), tax: Number(o.tax),
        total: Number(o.total), paidAmount: Number(o.paidAmount), changeAmount: Number(o.changeAmount),
        cashierName: cashierMap.get(o.cashierId) ?? "", branchName: branchMap.get(o.branchId) ?? "",
        customerName: null, tableName: null, items: [],
      })),
      total: orders.length, page: 1, limit: 20,
    });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
