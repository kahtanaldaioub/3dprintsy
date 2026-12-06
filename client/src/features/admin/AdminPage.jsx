import { useCallback, useEffect, useState } from "react";
import { Artwork, Glyph } from "../../components/Artwork.jsx";
import { governorateArabic } from "../../i18n/messages.js";
import { getId, money, niceDate } from "../../lib/format.js";

const blankProduct = {
  slug: "",
  nameEn: "",
  nameAr: "",
  descriptionEn: "",
  descriptionAr: "",
  category: "decor",
  priceSyp: 100000,
  inventory: 0,
  imageStyle: "vase",
  featured: false,
  active: true
};

export default function AdminPage({ api, token, lang, t, onNotice, onProductsChanged }) {
  const [section, setSection] = useState("products");
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [printers, setPrinters] = useState([]);
  const [form, setForm] = useState(blankProduct);
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loadAdmin = useCallback(async () => {
    setError("");
    try {
      const [productResult, orderResult, customerResult, printerResult] = await Promise.all([
        api("/admin/store/products", token),
        api("/admin/store/orders", token),
        api("/admin/store/customers", token),
        api("/admin/printers", token).catch((requestError) => ({ printers: [], printerError: requestError.message }))
      ]);
      setProducts(productResult.products);
      setOrders(orderResult.orders);
      setCustomers(customerResult.customers);
      setPrinters(printerResult.printers);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [api, token]);
  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);
  function editProduct(product) {
    setEditingId(getId(product));
    setForm({
      slug: product.slug,
      nameEn: product.nameEn,
      nameAr: product.nameAr,
      descriptionEn: product.descriptionEn,
      descriptionAr: product.descriptionAr,
      category: product.category,
      priceSyp: product.priceSyp,
      inventory: product.inventory,
      imageStyle: product.imageStyle,
      featured: product.featured,
      active: product.active
    });
    document.getElementById("product-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function saveProduct(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      ...form,
      slug: form.slug.trim().toLowerCase(),
      priceSyp: Number(form.priceSyp),
      inventory: Number(form.inventory)
    };
    try {
      const result = await api(editingId ? `/admin/store/products/${editingId}` : "/admin/store/products", token, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload)
      });
      setForm(blankProduct);
      setEditingId("");
      onNotice(t.productSaved, "success");
      await loadAdmin();
      onProductsChanged();
      return result;
    } catch (requestError) {
      setError(requestError.message || t.saveError);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function updateOrder(id, payload) {
    try {
      await api(`/admin/store/orders/${id}/${payload.status ? "status" : "payment"}`, token, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      await loadAdmin();
      onNotice(t.orderUpdated, "success");
    } catch (requestError) {
      onNotice(requestError.message, "error");
    }
  }
  const tabs = ["products", "orders", "customers", "printers"];
  return (
    <section className="content-page admin-page" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="page-intro"><span className="overline">KOTHAR / WORKSHOP</span><h1>{t.adminTitle}</h1><p>{t.adminIntro}</p></div>
      <div className="admin-tabs" role="tablist">{tabs.map((tab) => <button key={tab} role="tab" aria-selected={section === tab} className={section === tab ? "admin-tab active" : "admin-tab"} onClick={() => setSection(tab)}>{t[tab === "products" ? "products" : tab === "orders" ? "manageOrders" : tab === "customers" ? "customers" : "printerFleet"]}{tab === "products" && <span>{products.length}</span>}{tab === "orders" && <span>{orders.length}</span>}{tab === "customers" && <span>{customers.length}</span>}</button>)}</div>
      {error && <div className="inline-error admin-error" role="alert">{error} <button className="text-link" onClick={loadAdmin}>{t.tryAgain}</button></div>}
      {section === "products" && (
        <>
          <form id="product-editor" className="product-editor" onSubmit={saveProduct}>
            <div className="editor-heading"><div><span className="overline">{editingId ? t.edit : t.newProduct}</span><h2>{editingId ? t.saveChanges : t.newProduct}</h2></div>{editingId && <button type="button" className="text-link" onClick={() => { setForm(blankProduct); setEditingId(""); }}>{t.close}</button>}</div>
            <div className="editor-grid">
              <label className="field-label">{t.productNameEn}<input value={form.nameEn} onChange={(event) => setForm({ ...form, nameEn: event.target.value })} maxLength={100} required /></label>
              <label className="field-label">{t.productNameAr}<input value={form.nameAr} onChange={(event) => setForm({ ...form, nameAr: event.target.value })} maxLength={100} required dir="rtl" /></label>
              <label className="field-label">{t.descriptionEn}<textarea value={form.descriptionEn} onChange={(event) => setForm({ ...form, descriptionEn: event.target.value })} maxLength={600} rows={2} required /></label>
              <label className="field-label">{t.descriptionAr}<textarea value={form.descriptionAr} onChange={(event) => setForm({ ...form, descriptionAr: event.target.value })} maxLength={600} rows={2} required dir="rtl" /></label>
              <label className="field-label">Slug<input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required /></label>
              <label className="field-label">{t.category}<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{["toys", "accessories", "home", "decor", "gifts", "custom", "collectibles", "replacement"].map((item) => <option key={item} value={item}>{t[item]}</option>)}</select></label>
              <label className="field-label">{t.price}<input type="number" min="1" step="1" value={form.priceSyp} onChange={(event) => setForm({ ...form, priceSyp: event.target.value })} required /></label>
              <label className="field-label">{t.stock}<input type="number" min="0" step="1" value={form.inventory} onChange={(event) => setForm({ ...form, inventory: event.target.value })} required /></label>
              <label className="field-label">{t.imageStyle}<select value={form.imageStyle} onChange={(event) => setForm({ ...form, imageStyle: event.target.value })}>{["vase", "lamp", "organizer", "hook", "gift", "custom", "dragon", "octopus", "phoneStand", "headphoneStand", "moonLamp", "keychain", "planter", "cableOrganizer", "chessSet", "bookHolder", "architecture", "nameplate", "miniCar"].map((item) => <option key={item} value={item}>{t[`image${item[0].toUpperCase()}${item.slice(1)}`]}</option>)}</select></label>
            </div>
            <div className="editor-switches"><label><input type="checkbox" checked={form.featured} onChange={(event) => setForm({ ...form, featured: event.target.checked })} />{t.featuredToggle}</label><label><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />{t.activeToggle}</label></div>
            {error && <div className="inline-error" role="alert">{error}</div>}
            <button className="button button-dark" disabled={busy}>{busy ? t.saving : editingId ? t.saveChanges : t.saveProduct}<Glyph name="arrow" size={16} /></button>
          </form>
          <div className="admin-list-heading"><h2>{t.products}</h2><span>{products.length}</span></div>
          <div className="admin-product-list">{products.length ? products.map((product) => <article className={`admin-product-row ${!product.active ? "product-inactive" : ""}`} key={getId(product)}><div className={`admin-product-art product-tone-${product.category}`}><Artwork style={product.imageStyle} /></div><div className="admin-product-info"><strong>{product.nameEn} <span lang="ar">/ {product.nameAr}</span></strong><small>{t[product.category] ?? product.category} · {money(product.priceSyp, lang)} · {product.inventory} {t.stock}{!product.active ? " · Hidden" : ""}</small></div><button className="button button-outline admin-edit" onClick={() => editProduct(product)}>{t.edit}</button></article>) : <div className="admin-empty">{t.noAdminProducts}</div>}</div>
        </>
      )}
      {section === "orders" && (
        <div className="admin-order-list">
          {orders.length ? orders.map((order) => (
            <article className="admin-order-card" key={getId(order)}>
              <div className="admin-order-info">
                <span className="overline">#{String(getId(order)).slice(-6).toUpperCase()} · {order.type === "store" ? t.shop : order.type === "custom_design" ? t.customDesign : t.customPrint}</span>
                <strong>{order.owner?.name ?? t.emptyValue} · {order.owner?.email ?? ""}</strong>
                <small>{niceDate(order.createdAt, lang)}{order.totalSyp ? ` · ${money(order.totalSyp, lang)}` : ""}</small>
                {order.shipping && <div className="admin-shipping-details"><strong>{order.shipping.recipientName} · {order.shipping.phone}</strong><span>{order.shipping.deliveryMethod === "pickup" ? t.pickup : `${order.shipping.address}, ${order.shipping.city}, ${lang === "ar" ? governorateArabic[order.shipping.governorate] ?? order.shipping.governorate : order.shipping.governorate}`}</span><span>{t.payment}: {t[order.paymentMethod] ?? order.paymentMethod}</span></div>}
                {order.notes && <p className="admin-order-notes">{order.notes}</p>}
                <div className="admin-order-lines">
                  {order.type === "store"
                    ? order.items?.map((item, index) => <span key={index}>{lang === "ar" ? item.nameAr : item.nameEn} × {item.quantity}</span>)
                    : <span>{order.type === "custom_design" ? order.designBrief : order.model?.originalName ?? t.customPrint} · {order.material} × {order.quantity}</span>}
                </div>
              </div>
              <label className="admin-status-select"><small>{t.setStatus}</small><select value={order.status} disabled={order.status === "cancelled"} onChange={(event) => updateOrder(getId(order), { status: event.target.value })}>{["pending", "in_review", "printing", "ready", "completed", "cancelled"].map((status) => <option key={status} value={status}>{t[status] ?? status}</option>)}</select></label>
              {order.type === "store" && <label className="admin-status-select"><small>{t.setPayment}</small><select value={order.paymentStatus} onChange={(event) => updateOrder(getId(order), { paymentStatus: event.target.value })}>{["unpaid", "pending_confirmation", "paid"].map((status) => <option key={status} value={status}>{t[status]}</option>)}</select></label>}
            </article>
          )) : <div className="admin-empty">{t.noAdminOrders}</div>}
        </div>
      )}
      {section === "customers" && <div className="customer-table-wrap"><table className="customer-table"><thead><tr><th>{t.name}</th><th>{t.email}</th><th>{t.placedOn}</th></tr></thead><tbody>{customers.map((customer) => <tr key={getId(customer)}><td>{customer.name}</td><td>{customer.email}</td><td>{niceDate(customer.createdAt, lang)}</td></tr>)}</tbody></table>{!customers.length && <div className="admin-empty">{t.noCustomers}</div>}</div>}
      {section === "printers" && <div className="printer-grid">{printers.length ? printers.map((printer) => <article className="printer-admin-card" key={printer.id}><span className={`printer-light ${printer.online ? "light-online" : ""}`} /><strong>{printer.name}</strong><span>{printer.online ? printer.state : "OFFLINE"}</span><p>{printer.online ? printer.job?.name || "Idle" : printer.error}</p></article>) : <div className="admin-empty">{lang === "ar" ? "لا توجد طابعات مهيأة حالياً." : "No OctoPrint printers are configured yet."}</div>}</div>}
    </section>
  );
}
