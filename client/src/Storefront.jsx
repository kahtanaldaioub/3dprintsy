import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Brand from "./components/Brand.jsx";
import { Glyph } from "./components/Artwork.jsx";
import AdminPage from "./features/admin/AdminPage.jsx";
import AuthDialog from "./features/account/AuthDialog.jsx";
import CartDrawer from "./features/cart/CartDrawer.jsx";
import CustomPrintPage from "./features/custom-print/CustomPrintPage.jsx";
import OrdersPage from "./features/orders/OrdersPage.jsx";
import ShopPage from "./features/catalog/ShopPage.jsx";
import { copy } from "./i18n/messages.js";
import { getId } from "./lib/format.js";
import { useAppContext } from "./context/AppContext.jsx";

export default function Storefront() {
  const { api, isAuthenticated, user, signIn, signOut } = useAppContext();
  const [lang, setLang] = useState(() => localStorage.getItem("kdprints-language") || "en");
  const t = copy[lang] ?? copy.en;
  const [page, setPage] = useState("shop");
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kdprints-cart") || "{}");
    } catch {
      return {};
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [options, setOptions] = useState(null);
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(null);

  const refreshProducts = useCallback(async () => {
    setLoadingProducts(true);
    setProductError("");
    try {
      const result = await api("/products");
      setProducts(result.products);
    } catch (error) {
      setProductError(error.message);
    } finally {
      setLoadingProducts(false);
    }
  }, [api]);

  const reloadOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setOrders([]);
      return;
    }
    const result = await api("/orders");
    setOrders(result.orders);
  }, [api, isAuthenticated]);

  useEffect(() => {
    refreshProducts();
    api("/store/options").then(setOptions).catch((error) => setNotice({ kind: "error", text: error.message }));
  }, [api, refreshProducts]);

  useEffect(() => {
    reloadOrders().catch((error) => setNotice({ kind: "error", text: error.message }));
  }, [reloadOrders]);

  useEffect(() => {
    localStorage.setItem("kdprints-cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem("kdprints-language", lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const showNotice = useCallback((text, kind = "success") => {
    setNotice({ kind, text });
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 5200);
  }, []);

  function addToCart(product) {
    setCart((current) => {
      const id = getId(product);
      return { ...current, [id]: Math.min((current[id] ?? 0) + 1, Math.min(product.inventory, 100)) };
    });
    showNotice(t.productAdded);
  }

  function setQuantity(product, quantity) {
    const id = getId(product);
    setCart((current) => ({ ...current, [id]: quantity }));
  }

  function removeFromCart(product) {
    const id = getId(product);
    setCart((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  const cartLines = useMemo(() => Object.entries(cart)
    .map(([id, quantity]) => ({ product: products.find((product) => getId(product) === id), quantity }))
    .filter((line) => line.product && line.quantity > 0), [cart, products]);
  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "all" || product.category === category;
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [product.nameEn, product.nameAr, product.descriptionEn, product.descriptionAr]
      .some((value) => value.toLocaleLowerCase().includes(term));
    return matchesCategory && matchesSearch;
  }), [category, products, search]);

  function goTo(nextPage) {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startCheckout() {
    if (!user || !isAuthenticated) {
      setAuthOpen(true);
      return;
    }
    setCartOpen(true);
  }

  function onOrderPlaced(order) {
    setCart({});
    setCartOpen(false);
    setOrders((current) => [order, ...current.filter((item) => getId(item) !== getId(order))]);
    showNotice(t.orderSuccess);
    goTo("orders");
  }

  return (
    <div className="store-app" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="announcement-bar"><span className="announcement-dot" />{t.announcement}<button onClick={() => setLang(lang === "en" ? "ar" : "en")}>{t.language}</button></div>
      <header className="store-header">
        <Brand onClick={() => goTo("shop")} t={t} />
        <nav className="store-nav" aria-label={t.mainNavigation}>
          <button className={page === "shop" ? "nav-current" : ""} onClick={() => goTo("shop")}>{t.shop}</button>
          <button className={page === "custom" ? "nav-current" : ""} onClick={() => goTo("custom")}>{t.customNav}</button>
          {isAuthenticated && <button className={page === "orders" ? "nav-current" : ""} onClick={() => goTo("orders")}>{t.orders}</button>}
          {user?.isAdmin && <button className={page === "admin" ? "nav-current" : ""} onClick={() => goTo("admin")}>{t.admin}</button>}
        </nav>
        <div className="header-actions">
          <button className="header-quote" onClick={() => goTo("custom")}>{t.startPrint}<Glyph name="arrow" size={15} /></button>
          {user ? <div className="user-menu"><span className="user-avatar">{user.name?.slice(0, 1).toUpperCase()}</span><span className="user-name">{user.name}</span><button className="header-signin" onClick={() => signOut().catch((error) => showNotice(error.message, "error"))}>{t.signOut}</button></div> : <button className="header-signin" onClick={() => setAuthOpen(true)}>{t.signIn}</button>}
          <button className="cart-trigger" onClick={() => setCartOpen(true)} aria-label={`${t.viewBag} (${cartCount})`}><Glyph name="bag" size={19} /><span>{t.viewBag}</span><b>{cartCount}</b></button>
        </div>
      </header>

      {notice && <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}><span>{notice.kind === "error" ? "!" : "✓"}</span>{notice.text}<button onClick={() => setNotice(null)} aria-label={t.close}><Glyph name="close" size={16} /></button></div>}

      {page === "shop" && <ShopPage
        lang={lang}
        t={t}
        products={visibleProducts}
        loadingProducts={loadingProducts}
        productError={productError}
        category={category}
        setCategory={setCategory}
        search={search}
        setSearch={setSearch}
        onRetry={refreshProducts}
        onAdd={addToCart}
        onCustom={() => goTo("custom")}
        onBrowse={() => document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" })}
      />}
      {page === "orders" && <OrdersPage isAuthenticated={isAuthenticated} orders={orders} reloadOrders={reloadOrders} api={api} lang={lang} t={t} onNotice={showNotice} onRequireAuth={() => setAuthOpen(true)} />}
      {page === "custom" && <CustomPrintPage api={api} isAuthenticated={isAuthenticated} user={user} lang={lang} t={t} onRequireAuth={() => setAuthOpen(true)} onNotice={showNotice} reloadOrders={reloadOrders} />}
      {page === "admin" && user?.isAdmin && <AdminPage api={api} lang={lang} t={t} onNotice={showNotice} onProductsChanged={refreshProducts} />}

      <footer className="store-footer"><Brand onClick={() => goTo("shop")} footer t={t} /><span>{t.footerTagline}</span><span>{t.footerLocation}</span></footer>
      {cartOpen && <CartDrawer lines={cartLines} lang={lang} t={t} onClose={() => setCartOpen(false)} onQuantity={setQuantity} onRemove={removeFromCart} onCheckout={startCheckout} options={options} user={user} api={api} onOrderPlaced={onOrderPlaced} onNotice={showNotice} />}
      {authOpen && <AuthDialog api={api} onClose={() => setAuthOpen(false)} onSignedIn={signIn} lang={lang} t={t} />}
    </div>
  );
}
