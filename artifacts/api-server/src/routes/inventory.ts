import { Router } from "express";
import { db, inventoryTable, stockMovementsTable, productsTable, branchesTable, usersTable } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";

const router = Router();

function inArray(column: Parameters<typeof eq>[0], ids: number[]) {
  return sql`${column} = ANY(ARRAY[${sql.raw(ids.join(",") || "0")}]::int[])`;
}

router.get("/alerts", requireAuth, async (req, res) => {
  try {
    const { branchId } = req.query;
    const conditions = [sql`${inventoryTable.stock} <= ${inventoryTable.minStock}`];
    if (branchId) conditions.push(eq(inventoryTable.branchId, Number(branchId)));
    const items = await db.select({
      id: inventoryTable.id, productId: inventoryTable.productId, stock: inventoryTable.stock,
      minStock: inventoryTable.minStock, branchId: inventoryTable.branchId,
      productName: productsTable.name, branchName: branchesTable.name,
    }).from(inventoryTable)
      .innerJoin(productsTable, eq(inventoryTable.productId, productsTable.id))
      .innerJoin(branchesTable, eq(inventoryTable.branchId, branchesTable.id))
      .where(and(...conditions)).limit(50);
    res.json(items.map(i => ({
      productId: i.productId, productName: i.productName,
      alertType: i.stock === 0 ? "out_of_stock" : "low_stock",
      currentStock: i.stock, minStock: i.minStock, branchId: i.branchId, branchName: i.branchName,
    })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/movements", requireAuth, async (req, res) => {
  try {
    const { productId, branchId, page = 1, limit = 20 } = req.query;
    const conditions = [];
    if (productId) conditions.push(eq(stockMovementsTable.productId, Number(productId)));
    if (branchId) conditions.push(eq(stockMovementsTable.branchId, Number(branchId)));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (Number(page) - 1) * Number(limit);
    const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(stockMovementsTable).where(where);
    const movements = await db.select({
      id: stockMovementsTable.id, productId: stockMovementsTable.productId, type: stockMovementsTable.type,
      qty: stockMovementsTable.qty, branchId: stockMovementsTable.branchId, reason: stockMovementsTable.reason,
      notes: stockMovementsTable.notes, createdAt: stockMovementsTable.createdAt,
      productName: productsTable.name, branchName: branchesTable.name,
      createdByName: usersTable.name,
    }).from(stockMovementsTable)
      .innerJoin(productsTable, eq(stockMovementsTable.productId, productsTable.id))
      .innerJoin(branchesTable, eq(stockMovementsTable.branchId, branchesTable.id))
      .leftJoin(usersTable, eq(stockMovementsTable.createdBy, usersTable.id))
      .where(where).orderBy(desc(stockMovementsTable.createdAt)).limit(Number(limit)).offset(offset);
    res.json({
      data: movements.map(m => ({ ...m, createdBy: m.createdByName ?? "System" })),
      total: Number(total), page: Number(page), limit: Number(limit),
    });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/", requireAuth, async (req, res) => {
  try {
    const { branchId, lowStock, page = 1, limit = 20 } = req.query;
    const conditions = [];
    if (branchId) conditions.push(eq(inventoryTable.branchId, Number(branchId)));
    if (lowStock === "true") conditions.push(sql`${inventoryTable.stock} <= ${inventoryTable.minStock}`);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (Number(page) - 1) * Number(limit);
    const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(inventoryTable).where(where);
    const items = await db.select({
      id: inventoryTable.id, productId: inventoryTable.productId, stock: inventoryTable.stock,
      minStock: inventoryTable.minStock, branchId: inventoryTable.branchId, unit: inventoryTable.unit,
      costPrice: inventoryTable.costPrice, updatedAt: inventoryTable.updatedAt,
      productName: productsTable.name, sku: productsTable.sku, branchName: branchesTable.name,
    }).from(inventoryTable)
      .innerJoin(productsTable, eq(inventoryTable.productId, productsTable.id))
      .innerJoin(branchesTable, eq(inventoryTable.branchId, branchesTable.id))
      .where(where).limit(Number(limit)).offset(offset);
    res.json({
      data: items.map(i => ({ ...i, costPrice: Number(i.costPrice), isLowStock: i.stock <= i.minStock })),
      total: Number(total), page: Number(page), limit: Number(limit),
    });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/:id/adjust", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { type, qty, reason, notes } = req.body;
    if (!type || qty === undefined || !reason) { res.status(400).json({ error: "type, qty, reason required" }); return; }
    const [inv] = await db.select().from(inventoryTable).where(eq(inventoryTable.id, Number(req.params.id))).limit(1);
    if (!inv) { res.status(404).json({ error: "Not found" }); return; }
    const delta = type === "in" ? Number(qty) : type === "out" ? -Number(qty) : Number(qty) - inv.stock;
    const newStock = Math.max(0, inv.stock + delta);
    const [updated] = await db.update(inventoryTable).set({ stock: newStock, updatedAt: new Date() })
      .where(eq(inventoryTable.id, Number(req.params.id))).returning();
    await db.insert(stockMovementsTable).values({
      productId: inv.productId, branchId: inv.branchId, type, qty: delta, reason, notes, createdBy: req.user?.id,
    });
    res.json({ ...updated, costPrice: Number(updated.costPrice), isLowStock: newStock <= updated.minStock, productName: "", branchName: "" });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
