import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Boxes, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Clock3, CreditCard, Grid2X2, LayoutDashboard,
  Leaf, LogOut, Menu, Minus, Package, Plus, Search, Settings2, ShoppingBag,
  SlidersHorizontal, Sparkles, Truck, Users, X,
} from "lucide-react";

const API = import.meta.env.VITE_API_URL || "/api";
const money = (value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value || 0);
const date = (value) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));

async function request(path, options) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Something went wrong.");
  return body;
}

const navItems = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Products", icon: Grid2X2 },
  { name: "Orders", icon: ShoppingBag },
  { name: "Inventory", icon: Boxes },
];

export default function App() {
  const [page, setPage] = useState("Overview");
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All products");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [productData, orderData, summary, inventoryData] = await Promise.all([
        request("/products"), request("/orders"), request("/dashboard"), request("/inventory"),
      ]);
      setProducts(productData);
      setOrders(orderData);
      setDashboard(summary);
      setInventory(inventoryData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const filteredProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "All products" || product.category === category;
    const term = search.toLowerCase();
    return matchesCategory && (!term || `${product.name} ${product.description}`.toLowerCase().includes(term));
  }), [products, category, search]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const addToCart = (product) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      if (existing) return current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { ...product, quantity: 1 }];
    });
    setToast(`${product.name} added to your bag`);
  };
  const updateQuantity = (id, amount) => setCart((current) => current
    .map((item) => item.id === id ? { ...item, quantity: item.quantity + amount } : item)
    .filter((item) => item.quantity > 0));

  const checkout = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const order = await request("/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: form.get("name"),
          customerEmail: form.get("email"),
          items: cart.map(({ id, quantity }) => ({ productId: id, quantity })),
        }),
      });
      setCart([]);
      setCartOpen(false);
      setToast(`Order #${order.id} placed — thank you!`);
      setPage("Orders");
      await refresh();
    } catch (err) {
      setToast(err.message);
    }
  };

  const changeOrderStatus = async (id, status) => {
    try {
      await request(`/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      await refresh();
      setToast(`Order #${id} updated`);
    } catch (err) {
      setToast(err.message);
    }
  };

  const updateStock = async (product, delta) => {
    const stock = Number(product.stock) + delta;
    if (stock < 0) return;
    try {
      await request(`/inventory/${product.id}`, { method: "PATCH", body: JSON.stringify({ stock }) });
      await refresh();
    } catch (err) {
      setToast(err.message);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setPage("Overview"); }}>
          <span className="brand-mark">q<span>.</span></span>
          <span className="brand-name">quantplux<small>GOODS, CONSIDERED.</small></span>
        </a>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ name, icon: Icon }) => (
            <button key={name} className={`nav-link ${page === name ? "active" : ""}`} onClick={() => setPage(name)}>
              <Icon size={18} strokeWidth={1.8} /><span>{name}</span>
              {name === "Orders" && orders.length > 0 && <span className="nav-count">{orders.length}</span>}
            </button>
          ))}
        </nav>
        <div className="side-spacer" />
        <div className="side-card">
          <div className="side-card-icon"><Sparkles size={17} /></div>
          <strong>A little more intentional.</strong>
          <p>Thoughtful objects. Better everyday rituals.</p>
          <button onClick={() => setPage("Products")}>Explore the collection <ArrowRight size={14} /></button>
        </div>
        <button className="nav-link quiet-link"><CircleHelp size={18} /><span>Help & support</span></button>
        <div className="profile">
          <div className="avatar">AS</div>
          <div className="profile-copy"><strong>Alex Morgan</strong><span>Store owner</span></div>
          <button className="icon-button" aria-label="Account menu"><ChevronDown size={16} /></button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15} /><strong>{page}</strong></div>
          <div className="top-actions">
            <div className="store-status"><span /> Store is live</div>
            <button className="icon-button cart-button" aria-label={`Open shopping bag with ${cartCount} items`} onClick={() => setCartOpen(true)}>
              <ShoppingBag size={19} />{cartCount > 0 && <span className="cart-dot">{cartCount}</span>}
            </button>
            <div className="top-avatar">AM</div>
          </div>
        </header>

        <div className="page-content">
          {error && <div className="error-banner">{error}<button onClick={refresh}>Try again</button></div>}
          {loading && !dashboard ? <div className="loading-state"><span className="loader" />Getting your store ready…</div> : (
            <>
              {page === "Overview" && <Overview dashboard={dashboard} orders={orders} products={products} onNavigate={setPage} />}
              {page === "Products" && <Products products={filteredProducts} category={category} setCategory={setCategory} search={search} setSearch={setSearch} addToCart={addToCart} />}
              {page === "Orders" && <Orders orders={orders} onStatusChange={changeOrderStatus} />}
              {page === "Inventory" && <Inventory inventory={inventory} onStockChange={updateStock} />}
            </>
          )}
        </div>
        <footer className="app-footer"><span>© 2025 Quantplux Studio</span><span>Made for a more considered everyday <span className="footer-heart">♥</span></span></footer>
      </main>

      {cartOpen && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
        <section className="cart-drawer" aria-label="Shopping bag">
          <div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Your bag <span>({cartCount})</span></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close bag"><X size={20} /></button></div>
          {cart.length === 0 ? <div className="empty-state"><ShoppingBag size={30} /><h3>Your bag is taking a breather.</h3><p>Find something thoughtful for your everyday.</p><button className="dark-button" onClick={() => { setCartOpen(false); setPage("Products"); }}>Explore the collection <ArrowRight size={15} /></button></div> : <>
            <div className="cart-items">{cart.map((item) => <div className="cart-item" key={item.id}>
              <img src={item.image_url} alt="" /><div className="cart-item-main"><strong>{item.name}</strong><span>{money(item.price)}</span><div className="quantity-stepper"><button onClick={() => updateQuantity(item.id, -1)} aria-label={`Remove one ${item.name}`}><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => updateQuantity(item.id, 1)} aria-label={`Add one ${item.name}`}><Plus size={13} /></button></div></div>
              <button className="remove-item" aria-label={`Remove ${item.name}`} onClick={() => setCart((current) => current.filter((entry) => entry.id !== item.id))}><X size={15} /></button>
            </div>)}</div>
            <div className="cart-summary"><div><span>Subtotal</span><strong>{money(cartTotal)}</strong></div><small>Shipping and taxes calculated at checkout.</small></div>
            <form className="checkout-form" onSubmit={checkout}><label>Your name<input name="name" placeholder="Avery Stone" required minLength="2" maxLength="100" /></label><label>Email address<input name="email" type="email" placeholder="avery@example.com" required /></label><button type="submit" className="dark-button checkout-button">Place order · {money(cartTotal)} <ArrowRight size={16} /></button></form>
          </>}
          <div className="drawer-assurance"><Leaf size={15} /> Good choices, made to last.</div>
        </section>
      </div>}
      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  );
}

function Overview({ dashboard, orders, products, onNavigate }) {
  const stats = [
    { title: "Total orders", value: dashboard?.orders ?? 0, icon: ShoppingBag, delta: "Across all time", tone: "green" },
    { title: "Store revenue", value: money(dashboard?.revenue), icon: CreditCard, delta: "Lifetime sales", tone: "blue" },
    { title: "Products listed", value: dashboard?.products ?? 0, icon: Package, delta: "Across 3 categories", tone: "purple" },
    { title: "Units in stock", value: dashboard?.units_in_stock ?? 0, icon: Boxes, delta: `${dashboard?.low_stock ?? 0} items running low`, tone: "orange" },
  ];
  const categories = ["All products", ...new Set(products.map((product) => product.category))];
  return <>
    <div className="welcome-row"><div><div className="eyebrow">MONDAY, OCTOBER 21, 2025 <span className="eyebrow-dot">·</span> GOOD MORNING, ALEX</div><h1>Your store, at a glance.</h1><p>Here's what's happening with your business today.</p></div><button className="dark-button" onClick={() => onNavigate("Products")}><Plus size={16} /> Add a product</button></div>
    <div className="stats-grid">{stats.map(({ title, value, icon: Icon, delta, tone }) => <div className="stat-card" key={title}><div className="stat-top"><span>{title}</span><span className={`stat-icon ${tone}`}><Icon size={18} /></span></div><strong className="stat-value">{value}</strong><span className={`stat-foot ${tone === "orange" ? "warning-text" : ""}`}>{tone === "green" && <ArrowUpRight size={14} />}{delta}</span></div>)}</div>
    <div className="overview-grid">
      <section className="panel orders-panel"><div className="panel-header"><div><h2>Recent orders</h2><p>A little look at what's moving.</p></div><button className="text-button" onClick={() => onNavigate("Orders")}>View all <ArrowRight size={15} /></button></div>
        {orders.length ? <div className="table-wrap"><table><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>DATE</th><th>STATUS</th><th className="align-right">TOTAL</th></tr></thead><tbody>{orders.slice(0, 5).map((order) => <tr key={order.id}><td className="order-number">#QP-{String(order.id).padStart(4, "0")}</td><td><div className="customer-cell"><span className="customer-avatar">{order.customer_name?.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>{order.customer_name}</div></td><td className="muted-cell">{date(order.created_at)}</td><td><StatusBadge status={order.status} /></td><td className="align-right price-cell">{money(order.total)}</td></tr>)}</tbody></table></div> : <div className="table-empty"><ShoppingBag size={21} /><span>Your first order will look right at home here.</span></div>}
      </section>
      <section className="panel inventory-panel"><div className="panel-header"><div><h2>Inventory overview</h2><p>Know what's on your shelves.</p></div><button className="icon-button" onClick={() => onNavigate("Inventory")} aria-label="View inventory"><ArrowUpRight size={17} /></button></div>
        <div className="mini-inventory">{products.slice(0, 5).map((product) => <div className="mini-stock-row" key={product.id}><img src={product.image_url} alt="" /><div className="mini-stock-copy"><strong>{product.name}</strong><span>{product.category}</span></div><div className="mini-stock-count"><strong>{product.stock}</strong><span>units</span></div></div>)}</div>
        <button className="inventory-link" onClick={() => onNavigate("Inventory")}>Manage inventory <ArrowRight size={15} /></button>
      </section>
    </div>
    <section className="collection-strip"><div className="collection-copy"><div className="eyebrow">THE QUANTPLUX EDIT</div><h2>Objects with a little more <em>meaning.</em></h2><p>Well-made, thoughtfully chosen things for wherever life takes you.</p><button className="text-button" onClick={() => onNavigate("Products")}>Discover the collection <ArrowRight size={15} /></button></div><div className="collection-image"><img src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1000&q=85" alt="Thoughtfully curated everyday objects" /><div className="image-note"><Sparkles size={14} /> The good everyday edit</div></div></section>
    <div className="category-chips">{categories.map((item) => <span key={item}>{item}</span>)}</div>
  </>;
}

function Products({ products, category, setCategory, search, setSearch, addToCart }) {
  const categories = ["All products", "Audio", "Accessories", "Home"];
  return <><div className="welcome-row products-heading"><div><div className="eyebrow">CURATED FOR YOUR EVERYDAY</div><h1>The collection.</h1><p>Thoughtful goods, made for the way you live.</p></div><span className="product-count">{products.length} considered things</span></div>
    <div className="catalog-toolbar"><div className="category-tabs">{categories.map((item) => <button key={item} className={category === item ? "selected" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div><label className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find something good…" /><SlidersHorizontal size={16} /></label></div>
    {products.length ? <div className="product-grid">{products.map((product) => <article className="product-card" key={product.id}>
      <div className="product-image"><img src={product.image_url} alt={product.name} loading="lazy" />{product.badge && <span className={`product-badge ${product.badge === "LOW STOCK" ? "badge-warm" : ""}`}>{product.badge}</span>}<button className="quick-add" onClick={() => addToCart(product)} aria-label={`Add ${product.name} to bag`}><Plus size={18} /></button></div>
      <div className="product-info"><div><span className="product-category">{product.category}</span><h3>{product.name}</h3></div><strong>{money(product.price)}</strong></div><p className="product-description">{product.description}</p>
    </article>)}</div> : <div className="table-empty"><Search size={22} />No products found. Try a different search.</div>}</>;
}

function Orders({ orders, onStatusChange }) {
  return <><div className="welcome-row"><div><div className="eyebrow">YOUR STORE, IN MOTION</div><h1>Orders.</h1><p>The good things headed out into the world.</p></div><div className="order-total-pill"><ShoppingBag size={16} /> {orders.length} total orders</div></div>
    <section className="panel full-panel"><div className="panel-header"><div><h2>All orders</h2><p>Manage fulfillment and keep customers in the loop.</p></div><button className="filter-button"><SlidersHorizontal size={15} /> Filter <ChevronDown size={14} /></button></div>
      {orders.length ? <div className="table-wrap"><table><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>DATE</th><th>ITEMS</th><th>STATUS</th><th className="align-right">TOTAL</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td className="order-number">#QP-{String(order.id).padStart(4, "0")}</td><td><div className="customer-cell"><span className="customer-avatar">{order.customer_name?.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><span>{order.customer_name}<small className="email-cell">{order.customer_email}</small></span></div></td><td className="muted-cell">{date(order.created_at)}</td><td className="muted-cell">{order.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0} items</td><td><select className={`status-select status-${order.status.toLowerCase()}`} value={order.status} onChange={(event) => onStatusChange(order.id, event.target.value)} aria-label={`Status for order ${order.id}`}>{["Processing", "Shipped", "Delivered", "Cancelled"].map((status) => <option key={status}>{status}</option>)}</select></td><td className="align-right price-cell">{money(order.total)}</td></tr>)}</tbody></table></div> : <EmptyPanel icon={Package} title="A fresh start." text="Your orders will find their way here once customers discover your collection." />}</section></>;
}

function Inventory({ inventory, onStockChange }) {
  return <><div className="welcome-row"><div><div className="eyebrow">THE BACK ROOM, ALL TIDIED UP</div><h1>Inventory.</h1><p>A clear view of everything on your shelves.</p></div><div className="order-total-pill"><Boxes size={16} /> {inventory.reduce((sum, item) => sum + Number(item.stock), 0)} units across {inventory.length} products</div></div>
    <section className="panel full-panel"><div className="panel-header"><div><h2>Stock levels</h2><p>A gentle nudge when something's running low.</p></div><span className="low-stock-chip"><span /> {inventory.filter((item) => item.stock <= 10).length} running low</span></div>
      {inventory.length ? <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>STOCK LEVEL</th><th>STATUS</th><th className="align-right">ADJUST</th></tr></thead><tbody>{inventory.map((product) => <tr key={product.id}><td><div className="inventory-product"><span className="inventory-product-icon"><Package size={17} /></span><strong>{product.name}</strong></div></td><td className="muted-cell">{product.category}</td><td><div className="stock-bar-cell"><div className="stock-bar"><span className={product.stock <= 10 ? "bar-low" : ""} style={{ width: `${Math.min(Number(product.stock) * 3, 100)}%` }} /></div><strong>{product.stock}</strong></div></td><td><span className={`stock-status ${product.stock <= 10 ? "low" : "healthy"}`}><span />{product.stock <= 10 ? "Low stock" : "In stock"}</span></td><td><div className="stock-controls"><button disabled={product.stock <= 0} onClick={() => onStockChange(product, -1)} aria-label={`Decrease ${product.name} stock`}><Minus size={14} /></button><button onClick={() => onStockChange(product, 1)} aria-label={`Increase ${product.name} stock`}><Plus size={14} /></button></div></td></tr>)}</tbody></table></div> : <EmptyPanel icon={Boxes} title="Room for good things." text="New products and stock levels will show up right here." />}</section></>;
}

function StatusBadge({ status }) {
  const Icon = status === "Delivered" ? Check : status === "Shipped" ? Truck : status === "Cancelled" ? X : Clock3;
  return <span className={`status-badge status-${status.toLowerCase()}`}><Icon size={12} />{status}</span>;
}

function EmptyPanel({ icon: Icon, title, text }) {
  return <div className="empty-panel"><span className="empty-icon"><Icon size={22} /></span><h3>{title}</h3><p>{text}</p></div>;
}
