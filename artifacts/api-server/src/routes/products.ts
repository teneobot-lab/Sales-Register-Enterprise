import { Router } from "express";
import { db, productsTable, categoriesTable, productVariantsTable, productModifiersTable, modifierOptionsTable } from "@workspace/db";
import { eq, ilike, and, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

async function withRelations(products: (typeof productsTable.$inferSelect)[]) {
  if (!products.length) return [];
  const ids = products.map((p) => p.id);
  const idArray = sql.raw(`ARRAY[${ids.join(",")}]::int[]`);

  const variants = await db.select().from(productVariantsTable)
    .where(sql`${productVariantsTable.productId} = ANY(${idArray})`);
  const modifiers = await db.select().from(productModifiersTable)
    .where(sql`${productModifiersTable.productId} = ANY(${idArray})`);
  const modifierIds = modifiers.map((m) => m.id);
  const options = modifierIds.length
    ? await db.select().from(modifierOptionsTable)
        .where(sql`${modifierOptionsTable.modifierId} = ANY(${sql.raw(`ARRAY[${modifierIds.join(",")}]::int[]`)})`)
    : [];

  return products.map((p) => ({
    ...p,
    price: Number(p.price),
    taxRate: Number(p.taxRate),
    variants: variants
      .filter((v) => v.productId === p.id)
      .map((v) => ({ ...v, price: Number(v.price) })),
    modifiers: modifiers
      .filter((m) => m.productId === p.id)
      .map((m) => ({
        ...m,
        options: options
          .filter((o) => o.modifierId === m.id)
          .map((o) => ({ ...o, price: Number(o.price) })),
      })),
  }));
}

router.get("/search", requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q ?? "");
    const products = await db.select().from(productsTable)
      .where(and(eq(productsTable.isActive, true), ilike(productsTable.name, `%${q}%`)))
      .limit(20);
    const withRel = await withRelations(products);
    res.json(withRel.map((p) => ({ ...p, categoryName: null })));
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/", requireAuth, async (req, res) => {
  try {
    const { categoryId, search, isActive, page = 1, limit = 20 } = req.query;
    const conditions: ReturnType<typeof eq>[] = [];
    if (categoryId) conditions.push(eq(productsTable.categoryId, Number(categoryId)));
    if (search) conditions.push(ilike(productsTable.name, `%${search}%`));
    if (isActive !== undefined) conditions.push(eq(productsTable.isActive, isActive === "true"));

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (Number(page) - 1) * Number(limit);

    const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(productsTable).where(where);
    const products = await db.select().from(productsTable).where(where)
      .orderBy(productsTable.name).limit(Number(limit)).offset(offset);

    const withRel = await withRelations(products);

    const catIds = [...new Set(products.map((p) => p.categoryId).filter(Boolean))] as number[];
    const cats = catIds.length
      ? await db.select().from(categoriesTable)
          .where(sql`${categoriesTable.id} = ANY(${sql.raw(`ARRAY[${catIds.join(",")}]::int[]`)})`)
      : [];
    const catMap = new Map(cats.map((c) => [c.id, c.name]));

    res.json({
      data: withRel.map((p) => ({
        ...p,
        categoryName: p.categoryId ? (catMap.get(p.categoryId) ?? null) : null,
      })),
      total: Number(total),
      page: Number(page),
      limit: Number(limit),
    });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { name, description, price, sku, barcode, imageUrl, categoryId, type, stock, minStock, taxRate } = req.body;
    if (!name || price === undefined || !categoryId) {
      res.status(400).json({ error: "name, price, categoryId required" });
      return;
    }
    const [product] = await db.insert(productsTable).values({
      name, description, price: String(price), sku, barcode, imageUrl,
      categoryId: Number(categoryId), type: type ?? "product",
      stock: stock ?? 0, minStock: minStock ?? 5, taxRate: String(taxRate ?? 0),
    }).returning();
    res.status(201).json({ ...product, price: Number(product.price), taxRate: Number(product.taxRate), variants: [], modifiers: [], categoryName: null });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, Number(req.params.id))).limit(1);
    if (!product) { res.status(404).json({ error: "Not found" }); return; }
    const [withRel] = await withRelations([product]);
    res.json({ ...withRel, categoryName: null });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const allowed = ["name","description","price","sku","barcode","imageUrl","categoryId","type","stock","minStock","taxRate","isActive"];
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        update[k] = (k === "price" || k === "taxRate") ? String(req.body[k]) : req.body[k];
      }
    }
    const [product] = await db.update(productsTable).set(update).where(eq(productsTable.id, Number(req.params.id))).returning();
    if (!product) { res.status(404).json({ error: "Not found" }); return; }
    const [withRel] = await withRelations([product]);
    res.json({ ...withRel, categoryName: null });
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

router.delete("/:id", requireAuth, async (req, res) => {
  try {
    await db.update(productsTable).set({ isActive: false }).where(eq(productsTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    req.log?.error(err);
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
