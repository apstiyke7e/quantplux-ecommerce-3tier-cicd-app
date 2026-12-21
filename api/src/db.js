import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

export async function initializeDatabase() {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      await pool.query("SELECT 1");
      break;
    } catch (error) {
      if (attempt === 20) throw error;
      console.warn(`Database not ready (attempt ${attempt}/20); retrying in 2s`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      image_url TEXT NOT NULL,
      badge TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Processing'
        CHECK (status IN ('Processing', 'Shipped', 'Delivered', 'Cancelled')),
      total NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0)
    );
    CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON order_items(order_id);
  `);

  const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM products");
  if (rows[0].count === 0) {
    await pool.query(`
      INSERT INTO products (name, category, description, price, stock, image_url, badge) VALUES
      ('Studio Headphones', 'Audio', 'Immersive, beautifully balanced sound. Made for the long listen.', 189, 28, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=85', 'BESTSELLER'),
      ('Everyday Carry Pack', 'Accessories', 'A considered, weather-ready pack for wherever the day goes.', 124, 16, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=85', 'NEW'),
      ('Analog Desk Clock', 'Home', 'A quiet, sculptural timepiece for a more intentional workspace.', 86, 34, 'https://images.unsplash.com/photo-1508057198894-247b23fe5ade?auto=format&fit=crop&w=900&q=85', NULL),
      ('Ceramic Pour-over Set', 'Home', 'Slow mornings start here. Hand-finished ceramic, two-piece set.', 68, 9, 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=85', 'LOW STOCK'),
      ('Wireless Speaker', 'Audio', 'Room-filling sound in a compact, travel-ready silhouette.', 149, 21, 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=85', NULL),
      ('Minimal Weekender', 'Accessories', 'Thoughtful storage and durable canvas for quick escapes.', 158, 12, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=85', NULL),
      ('Soft Glow Lamp', 'Home', 'Warm, adjustable light with a clean, timeless profile.', 112, 25, 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85', NULL),
      ('On-ear Wireless', 'Audio', 'All-day comfort and crisp sound, without the extra weight.', 96, 7, 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=85', 'LOW STOCK')
    `);
  }
}
