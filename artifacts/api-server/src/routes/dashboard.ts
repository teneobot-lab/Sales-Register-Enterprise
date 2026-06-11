import { Router } from "express";
import { db, ordersTable, customersTable, productsTable, orderItemsTable, usersTable } from "@workspace/db";
import { eq, and, sql, gte, lte, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function inArray(column: Parameters<typeof eq>[0], ids: number[]) {
  return sql`${column} = ANY(ARRAY[${sql.raw(ids.join(",") || "0")}]::int[])`;
}

router.get("/summary", requireAuth, async (req, res) => {
  try {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const branchCond = branchId ? eq(ordersTable.branchId, branchId) : undefined;

    const [todayStats] = await db.select({
      revenue: sql<number>`COALESCE(SUM(${ordersTable.total}::numeric), 0)`,
      orders: sql<number>`COUNT(*)::int`,
    }).from(ordersTable).where(and(branchCond, gte(ordersTable.createdAt, today), lte(ordersTable.createdAt, tomorrow), eq(ordersTable.status, "completed")));

    const [yesterdayStats] = await db.select({
      revenue: sql<number>`COALESCE(SUM(${ordersTable.total}::numeric), 0)`,
      orders: sql<number>`COUNT(*)::int`,
    }).from(ordersTable).where(and(branchCond, gte(ordersTable.createdAt, yesterday), lte(ordersTable.createdAt, today), eq(ordersTable.status, "completed")));

    const [{ totalCustomers }] = await db.select({ totalCustomers: sql<number>`COUNT(*)::int` }).from(customersTable);
    const [{ totalProducts }] = await db.select({ totalProducts: sql<number>`COUNT(*)::int` }).from(productsTable).where(eq(productsTable.isActive, true));
    const [{ pendingOrders }] = await db.select({ pendingOrders: sql<number>`COUNT(*)::int` }).from(ordersTable)
      .where(and(branchCond, eq(ordersTable.status, "pending")));

    const todayRevenue = Number(todayStats.revenue);
    const yesterdayRevenue = Number(yesterdayStats.revenue);
    const todayOrders = Number(todayStats.orders);
    const yesterdayOrders = Number(yesterdayStats.orders);

    res.json({
      totalRevenue: todayRevenue, totalOrders: todayOrders,
      totalCustomers: Number(totalCustomers), totalProducts: Number(totalProducts),
      revenueGrowth: yesterdayRevenue > 0 ? ((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100 : 0,
      ordersGrowth: yesterdayOrders > 0 ? ((todayOrders - yesterdayOrders) / yesterdayOrders) * 100 : 0,
      avgOrderValue: todayOrders > 0 ? todayRevenue / todayOrders : 0,
      pendingOrders: Number(pendingOrders),
    });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/sales-chart", requireAuth, async (req, res) => {
  try {
    const period = req.query.period === "30d" ? 30 : 7;
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const from = new Date(); from.setDate(from.getDate() - period); from.setHours(0, 0, 0, 0);
    const cond = and(
      branchId ? eq(ordersTable.branchId, branchId) : undefined,
      gte(ordersTable.createdAt, from),
      eq(ordersTable.status, "completed"),
    );
    const rows = await db.select({
      date: sql<string>`DATE(${ordersTable.createdAt})::text`,
      revenue: sql<number>`COALESCE(SUM(${ordersTable.total}::numeric), 0)`,
      orders: sql<number>`COUNT(*)::int`,
    }).from(ordersTable).where(cond)
      .groupBy(sql`DATE(${ordersTable.createdAt})`)
      .orderBy(sql`DATE(${ordersTable.createdAt})`);

    const map = new Map(rows.map(r => [r.date, r]));
    const result = [];
    for (let i = period - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      result.push(map.get(dateStr) ?? { date: dateStr, revenue: 0, orders: 0 });
    }
    res.json(result.map(r => ({ ...r, revenue: Number(r.revenue), orders: Number(r.orders) })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/top-products", requireAuth, async (req, res) => {
  try {
    const limit = Number(req.query.limit ?? 5);
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const thirtyDaysAgo = new Date(); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const cond = and(
      branchId ? eq(ordersTable.branchId, branchId) : undefined,
      eq(ordersTable.status, "completed"),
      gte(ordersTable.createdAt, thirtyDaysAgo),
    );
    const rows = await db.select({
      productId: orderItemsTable.productId,
      name: orderItemsTable.productName,
      qty: sql<number>`SUM(${orderItemsTable.qty})::int`,
      revenue: sql<number>`SUM(${orderItemsTable.subtotal}::numeric)`,
    }).from(orderItemsTable)
      .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
      .where(cond)
      .groupBy(orderItemsTable.productId, orderItemsTable.productName)
      .orderBy(sql`SUM(${orderItemsTable.qty}) DESC`)
      .limit(limit);

    if (!rows.length) { res.json([]); return; }

    const productIds = rows.map(r => r.productId);
    const products = await db.select({ id: productsTable.id, imageUrl: productsTable.imageUrl })
      .from(productsTable).where(inArray(productsTable.id, productIds));
    const imgMap = new Map(products.map(p => [p.id, p.imageUrl]));

    res.json(rows.map(r => ({
      productId: r.productId, name: r.name,
      qty: Number(r.qty), revenue: Number(r.revenue),
      imageUrl: imgMap.get(r.productId) ?? null, categoryName: null,
    })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/recent-orders", requireAuth, async (req, res) => {
  try {
    const limit = Number(req.query.limit ?? 10);
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const cond = branchId ? eq(ordersTable.branchId, branchId) : undefined;
    const orders = await db.select().from(ordersTable).where(cond)
      .orderBy(desc(ordersTable.createdAt)).limit(limit);

    if (!orders.length) { res.json([]); return; }

    const cashierIds = [...new Set(orders.map(o => o.cashierId))];
    const cashiers = await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable)
      .where(inArray(usersTable.id, cashierIds));
    const cashierMap = new Map(cashiers.map(c => [c.id, c.name]));

    res.json(orders.map(o => ({
      ...o,
      subtotal: Number(o.subtotal), discount: Number(o.discount), tax: Number(o.tax),
      total: Number(o.total), paidAmount: Number(o.paidAmount), changeAmount: Number(o.changeAmount),
      cashierName: cashierMap.get(o.cashierId) ?? "",
      branchName: "", customerName: null, tableName: null, items: [],
    })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/hourly-sales", requireAuth, async (req, res) => {
  try {
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    const cond = and(
      branchId ? eq(ordersTable.branchId, branchId) : undefined,
      gte(ordersTable.createdAt, today), lte(ordersTable.createdAt, tomorrow),
      eq(ordersTable.status, "completed"),
    );
    const rows = await db.select({
      hour: sql<number>`EXTRACT(HOUR FROM ${ordersTable.createdAt})::int`,
      revenue: sql<number>`COALESCE(SUM(${ordersTable.total}::numeric), 0)`,
      orders: sql<number>`COUNT(*)::int`,
    }).from(ordersTable).where(cond)
      .groupBy(sql`EXTRACT(HOUR FROM ${ordersTable.createdAt})`)
      .orderBy(sql`EXTRACT(HOUR FROM ${ordersTable.createdAt})`);

    const map = new Map(rows.map(r => [r.hour, r]));
    res.json(Array.from({ length: 24 }, (_, h) =>
      map.get(h) ? { ...map.get(h)!, revenue: Number(map.get(h)!.revenue), orders: Number(map.get(h)!.orders) }
      : { hour: h, revenue: 0, orders: 0 }
    ));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
