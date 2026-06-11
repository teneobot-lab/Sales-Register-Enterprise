import { Router } from "express";
import { db, ordersTable, orderItemsTable, usersTable, branchesTable, customersTable, productsTable, inventoryTable, stockMovementsTable } from "@workspace/db";
import { eq, and, sql, desc, gte, lte, ilike } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";

const router = Router();

function inArray(column: Parameters<typeof eq>[0], ids: number[]) {
  return sql`${column} = ANY(ARRAY[${sql.raw(ids.join(",") || "0")}]::int[])`;
}

function numericOrder(o: typeof ordersTable.$inferSelect) {
  return {
    ...o,
    subtotal: Number(o.subtotal), discount: Number(o.discount), tax: Number(o.tax),
    total: Number(o.total), paidAmount: Number(o.paidAmount), changeAmount: Number(o.changeAmount),
  };
}

async function enrichOrders(orders: (typeof ordersTable.$inferSelect)[]) {
  if (!orders.length) return [];
  const cashierIds = [...new Set(orders.map(o => o.cashierId))];
  const branchIds = [...new Set(orders.map(o => o.branchId))];
  const customerIds = [...new Set(orders.map(o => o.customerId).filter(Boolean))] as number[];
  const orderIds = orders.map(o => o.id);

  const [cashiers, branches, customers, items] = await Promise.all([
    db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, cashierIds)),
    db.select({ id: branchesTable.id, name: branchesTable.name }).from(branchesTable).where(inArray(branchesTable.id, branchIds)),
    customerIds.length
      ? db.select({ id: customersTable.id, name: customersTable.name }).from(customersTable).where(inArray(customersTable.id, customerIds))
      : Promise.resolve([]),
    db.select().from(orderItemsTable).where(inArray(orderItemsTable.orderId, orderIds)),
  ]);

  const cashierMap = new Map(cashiers.map(c => [c.id, c.name]));
  const branchMap = new Map(branches.map(b => [b.id, b.name]));
  const customerMap = new Map(customers.map(c => [c.id, c.name]));
  const itemsByOrder = new Map<number, (typeof orderItemsTable.$inferSelect)[]>();
  for (const item of items) {
    if (!itemsByOrder.has(item.orderId)) itemsByOrder.set(item.orderId, []);
    itemsByOrder.get(item.orderId)!.push(item);
  }

  return orders.map(o => ({
    ...numericOrder(o),
    cashierName: cashierMap.get(o.cashierId) ?? "",
    branchName: branchMap.get(o.branchId) ?? "",
    customerName: o.customerId ? customerMap.get(o.customerId) ?? null : null,
    tableName: null,
    items: (itemsByOrder.get(o.id) ?? []).map(i => ({
      ...i,
      unitPrice: Number(i.unitPrice), discount: Number(i.discount), subtotal: Number(i.subtotal),
    })),
  }));
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const { status, branchId, cashierId, date, dateFrom, dateTo, search, page = 1, limit = 20 } = req.query;
    const conditions = [];
    if (status && status !== "all") conditions.push(eq(ordersTable.status, String(status)));
    if (branchId) conditions.push(eq(ordersTable.branchId, Number(branchId)));
    if (cashierId) conditions.push(eq(ordersTable.cashierId, Number(cashierId)));
    if (date) {
      const start = new Date(String(date));
      const end = new Date(start); end.setDate(end.getDate() + 1);
      conditions.push(gte(ordersTable.createdAt, start));
      conditions.push(lte(ordersTable.createdAt, end));
    } else {
      if (dateFrom) conditions.push(gte(ordersTable.createdAt, new Date(String(dateFrom))));
      if (dateTo) {
        const end = new Date(String(dateTo)); end.setDate(end.getDate() + 1);
        conditions.push(lte(ordersTable.createdAt, end));
      }
    }
    if (search) conditions.push(ilike(ordersTable.orderNumber, `%${search}%`));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (Number(page) - 1) * Number(limit);
    const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(ordersTable).where(where);
    const orders = await db.select().from(ordersTable).where(where)
      .orderBy(desc(ordersTable.createdAt)).limit(Number(limit)).offset(offset);
    const enriched = await enrichOrders(orders);
    res.json({ data: enriched, total: Number(total), page: Number(page), limit: Number(limit) });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { type, tableId, customerId, branchId, items, discount = 0, paymentMethod, paidAmount, notes } = req.body;
    if (!items?.length || !branchId || !paymentMethod || paidAmount === undefined) {
      res.status(400).json({ error: "Required fields missing" }); return;
    }

    const subtotal = (items as { unitPrice: number; qty: number; discount?: number }[]).reduce(
      (sum, i) => sum + (i.unitPrice * i.qty - (i.discount ?? 0)), 0
    );
    const taxAmount = subtotal * 0.11;
    const total = subtotal - Number(discount) + taxAmount;
    const changeAmount = Number(paidAmount) - total;
    const orderNumber = `TRX-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const order = await db.transaction(async (tx) => {
      const [newOrder] = await tx.insert(ordersTable).values({
        orderNumber, status: "completed", type: type ?? "takeaway",
        tableId: tableId ?? null, customerId: customerId ?? null,
        cashierId: req.user!.id, branchId: Number(branchId),
        subtotal: String(subtotal), discount: String(discount),
        tax: String(taxAmount), total: String(total),
        paidAmount: String(paidAmount), changeAmount: String(Math.max(0, changeAmount)),
        paymentMethod, notes,
      }).returning();

      for (const item of items as { productId: number; unitPrice: number; qty: number; discount?: number; variantId?: number; variantName?: string; notes?: string }[]) {
        const [product] = await tx.select().from(productsTable).where(eq(productsTable.id, item.productId)).limit(1);
        const itemSubtotal = item.unitPrice * item.qty - (item.discount ?? 0);
        await tx.insert(orderItemsTable).values({
          orderId: newOrder.id, productId: item.productId, variantId: item.variantId ?? null,
          productName: product?.name ?? `Product ${item.productId}`, variantName: item.variantName ?? null,
          qty: item.qty, unitPrice: String(item.unitPrice),
          discount: String(item.discount ?? 0), subtotal: String(itemSubtotal), notes: item.notes ?? null,
        });

        if (product) {
          await tx.update(productsTable)
            .set({ stock: sql`GREATEST(0, ${productsTable.stock} - ${item.qty})` })
            .where(eq(productsTable.id, item.productId));

          const [inv] = await tx.select().from(inventoryTable)
            .where(and(eq(inventoryTable.productId, item.productId), eq(inventoryTable.branchId, Number(branchId)))).limit(1);
          if (inv) {
            await tx.update(inventoryTable)
              .set({ stock: sql`GREATEST(0, ${inventoryTable.stock} - ${item.qty})`, updatedAt: new Date() })
              .where(and(eq(inventoryTable.productId, item.productId), eq(inventoryTable.branchId, Number(branchId))));
          }

          await tx.insert(stockMovementsTable).values({
            productId: item.productId, branchId: Number(branchId),
            type: "out", qty: -item.qty,
            reason: "sale", notes: `Order ${orderNumber}`,
            createdBy: req.user!.id,
          });
        }
      }

      if (customerId) {
        const [customer] = await tx.select().from(customersTable).where(eq(customersTable.id, customerId)).limit(1);
        if (customer) {
          const newTotalSpent = Number(customer.totalSpent) + total;
          const tier = newTotalSpent >= 10000000 ? "platinum" : newTotalSpent >= 3000000 ? "gold" : newTotalSpent >= 1000000 ? "silver" : "bronze";
          await tx.update(customersTable).set({
            totalSpent: String(newTotalSpent), totalOrders: customer.totalOrders + 1,
            points: customer.points + Math.floor(total / 10000), tier, updatedAt: new Date(),
          }).where(eq(customersTable.id, customerId));
        }
      }

      return newOrder;
    });

    const [enriched] = await enrichOrders([order]);
    res.status(201).json(enriched);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed to create order" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, Number(req.params.id))).limit(1);
    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    const [enriched] = await enrichOrders([order]);
    res.json(enriched);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const { status, notes } = req.body;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (status !== undefined) update.status = status;
    if (notes !== undefined) update.notes = notes;
    const [order] = await db.update(ordersTable).set(update).where(eq(ordersTable.id, Number(req.params.id))).returning();
    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    const [enriched] = await enrichOrders([order]);
    res.json(enriched);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/:id/cancel", requireAuth, async (req: AuthRequest, res) => {
  try {
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, Number(req.params.id))).limit(1);
    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    if (order.status === "cancelled") { res.status(400).json({ error: "Already cancelled" }); return; }

    await db.transaction(async (tx) => {
      await tx.update(ordersTable).set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(ordersTable.id, order.id));

      const items = await tx.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
      for (const item of items) {
        await tx.update(productsTable)
          .set({ stock: sql`${productsTable.stock} + ${item.qty}` })
          .where(eq(productsTable.id, item.productId));
        await tx.insert(stockMovementsTable).values({
          productId: item.productId, branchId: order.branchId,
          type: "in", qty: item.qty,
          reason: "order_cancelled", notes: `Cancel order ${order.orderNumber}`,
          createdBy: req.user!.id,
        });
      }
    });

    const [updated] = await db.select().from(ordersTable).where(eq(ordersTable.id, order.id)).limit(1);
    const [enriched] = await enrichOrders([updated]);
    res.json(enriched);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/:id/refund", requireAuth, async (req: AuthRequest, res) => {
  try {
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, Number(req.params.id))).limit(1);
    if (!order) { res.status(404).json({ error: "Not found" }); return; }

    await db.transaction(async (tx) => {
      await tx.update(ordersTable).set({ status: "refunded", updatedAt: new Date() })
        .where(eq(ordersTable.id, order.id));

      const items = await tx.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
      for (const item of items) {
        await tx.update(productsTable)
          .set({ stock: sql`${productsTable.stock} + ${item.qty}` })
          .where(eq(productsTable.id, item.productId));
        await tx.insert(stockMovementsTable).values({
          productId: item.productId, branchId: order.branchId,
          type: "in", qty: item.qty,
          reason: "refund", notes: `Refund order ${order.orderNumber}`,
          createdBy: req.user!.id,
        });
      }
    });

    const [updated] = await db.select().from(ordersTable).where(eq(ordersTable.id, order.id)).limit(1);
    const [enriched] = await enrichOrders([updated]);
    res.json(enriched);
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
