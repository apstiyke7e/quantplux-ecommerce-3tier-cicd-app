import express from "express";
import helmet from "helmet";
import { pool } from "./db.js";

export const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    next(error);
  }
});

app.get("/api/products", async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const values = [];
    const conditions = [];
    if (category && category !== "All products") {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }
    if (search) {
      values.push(`%${String(search).slice(0, 100)}%`);
      conditions.push(`(name ILIKE $${values.length} OR description ILIKE $${values.length})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows } = await pool.query(`SELECT * FROM products ${where} ORDER BY id`, values);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/inventory", async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT id, name, category, stock,
        CASE WHEN stock <= 10 THEN 'Low stock' ELSE 'In stock' END AS stock_status
      FROM products ORDER BY stock ASC, name ASC
    `);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/inventory/:id", async (req, res, next) => {
  const quantity = Number(req.body?.stock);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100_000) {
    return res.status(400).json({ error: "Stock must be a whole number between 0 and 100,000." });
  }
  try {
    const { rows } = await pool.query(
      "UPDATE products SET stock = $1 WHERE id = $2 RETURNING id, name, stock",
      [quantity, req.params.id],
    );
    if (!rows[0]) return res.status(404).json({ error: "Product not found." });
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get("/api/orders", async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT o.id, o.customer_name, o.customer_email, o.status, o.total, o.created_at,
        COALESCE(json_agg(json_build_object(
          'productId', oi.product_id, 'productName', oi.product_name,
          'quantity', oi.quantity, 'unitPrice', oi.unit_price
        )) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
      FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
      GROUP BY o.id ORDER BY o.created_at DESC LIMIT 100
    `);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.post("/api/orders", async (req, res, next) => {
  const { customerName, customerEmail, items } = req.body ?? {};
  if (typeof customerName !== "string" || customerName.trim().length < 2 || customerName.length > 100) {
    return res.status(400).json({ error: "Enter a customer name between 2 and 100 characters." });
  }
  if (typeof customerEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || customerEmail.length > 254) {
    return res.status(400).json({ error: "Enter a valid customer email address." });
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
    return res.status(400).json({ error: "An order must contain between 1 and 50 products." });
  }
  const quantities = new Map();
  for (const item of items) {
    if (!Number.isInteger(item?.productId) || !Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > 100) {
      return res.status(400).json({ error: "Each order item needs a valid product ID and quantity (1–100)." });
    }
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const productIds = [...quantities.keys()].sort((a, b) => a - b);
    const { rows: products } = await client.query(
      "SELECT id, name, price, stock FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE",
      [productIds],
    );
    if (products.length !== productIds.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "One or more products are no longer available." });
    }
    for (const product of products) {
      const requested = quantities.get(product.id);
      if (product.stock < requested) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: `Not enough stock for ${product.name}. Only ${product.stock} remain.` });
      }
    }
    const total = products.reduce((sum, product) => sum + Number(product.price) * quantities.get(product.id), 0);
    const { rows: [order] } = await client.query(
      "INSERT INTO orders (customer_name, customer_email, total) VALUES ($1, $2, $3) RETURNING *",
      [customerName.trim(), customerEmail.trim(), total.toFixed(2)],
    );
    for (const product of products) {
      const quantity = quantities.get(product.id);
      await client.query("UPDATE products SET stock = stock - $1 WHERE id = $2", [quantity, product.id]);
      await client.query(
        "INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price) VALUES ($1, $2, $3, $4, $5)",
        [order.id, product.id, product.name, quantity, product.price],
      );
    }
    await client.query("COMMIT");
    res.status(201).json({ ...order, items: products.map((product) => ({
      productId: product.id,
      productName: product.name,
      quantity: quantities.get(product.id),
      unitPrice: product.price,
    })) });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

app.patch("/api/orders/:id/status", async (req, res, next) => {
  const allowed = ["Processing", "Shipped", "Delivered", "Cancelled"];
  if (!allowed.includes(req.body?.status)) {
    return res.status(400).json({ error: `Status must be one of: ${allowed.join(", ")}.` });
  }
  try {
    const { rows } = await pool.query(
      "UPDATE orders SET status = $1 WHERE id = $2 RETURNING id, status",
      [req.body.status, req.params.id],
    );
    if (!rows[0]) return res.status(404).json({ error: "Order not found." });
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get("/api/dashboard", async (_req, res, next) => {
  try {
    const [{ rows: [summary] }, { rows: recentOrders }] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM products) AS products,
          (SELECT COALESCE(SUM(stock), 0)::int FROM products) AS units_in_stock,
          (SELECT COUNT(*)::int FROM orders WHERE status != 'Cancelled') AS orders,
          (SELECT COALESCE(SUM(total), 0)::numeric(12,2) FROM orders WHERE status != 'Cancelled') AS revenue,
          (SELECT COUNT(*)::int FROM products WHERE stock <= 10) AS low_stock
      `),
      pool.query("SELECT id, customer_name, status, total, created_at FROM orders ORDER BY created_at DESC LIMIT 5"),
    ]);
    res.json({ ...summary, recentOrders });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});
