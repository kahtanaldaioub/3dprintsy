import { useState } from "react";
import { Glyph } from "../../components/Artwork.jsx";
import { governorateArabic } from "../../i18n/messages.js";
import { getId, money, niceDate } from "../../lib/format.js";

function OrderCard({ order, lang, t, onCancel, canceling }) {
  const statusLabel = order.status === "cancelled" ? t.cancelledStatus : t[order.status] ?? order.status;
  const storeOrder = order.type === "store";
  const lineItems = order.items ?? [];
  return (
    <article className="order-card">
      <div className="order-card-head">
        <div><span className="overline">{t.order} #{String(getId(order)).slice(-6).toUpperCase()}</span><strong>{niceDate(order.createdAt, lang)}</strong></div>
        <span className={`status-pill status-${order.status}`}>{statusLabel}</span>
      </div>
      {storeOrder ? (
        <div className="order-card-items">
          {lineItems.map((item, index) => <div className="order-card-item" key={`${getId(item.product) ?? item.nameEn}-${index}`}><span>{lang === "ar" ? item.nameAr : item.nameEn} × {item.quantity}</span><strong>{money(item.lineTotalSyp, lang)}</strong></div>)}
          <div className="order-card-item order-card-total"><span>{t.subtotal}</span><strong>{money(order.subtotalSyp, lang)}</strong></div>
          {order.shipping && <div className="order-delivery-summary"><span>{order.shipping.deliveryMethod === "pickup" ? t.pickup : `${order.shipping.city}, ${lang === "ar" ? governorateArabic[order.shipping.governorate] ?? order.shipping.governorate : order.shipping.governorate}`}</span><span>{order.shipping.deliveryMethod === "pickup" ? t.pickupEstimate : order.shipping.governorate === "Latakia" ? t.deliveryEstimateLocal : t.deliveryEstimateOther}</span><span>{t.payment}: {t[order.paymentMethod] ?? order.paymentMethod} · {t[order.paymentStatus] ?? order.paymentStatus}</span></div>}
          <div className="order-card-foot"><span>{t.deliveryFee}: {money(order.shipping?.feeSyp ?? 0, lang)}</span><strong>{money(order.totalSyp, lang)}</strong></div>
        </div>
      ) : (
        <div className="order-card-custom"><strong>{order.type === "custom_design" ? t.customDesign : order.model?.originalName ?? t.customPrint}</strong>{order.designBrief && <p>{order.designBrief}</p>}<span>{order.material} · {t.quantity} {order.quantity} · {niceDate(order.createdAt, lang)}</span></div>
      )}
      {order.status === "pending" && <button className="cancel-order-button" disabled={canceling} onClick={() => onCancel(order)}>{canceling ? t.canceling : t.cancel}</button>}
    </article>
  );
}

export default function OrdersPage({ isAuthenticated, orders, reloadOrders, api, lang, t, onNotice, onRequireAuth }) {
  const [canceling, setCanceling] = useState("");
  async function cancelOrder(order) {
    if (!window.confirm(t.cancelConfirm)) return;
    const id = getId(order);
    setCanceling(id);
    try {
      await api(`/orders/${id}/cancel`, { method: "PATCH" });
      await reloadOrders();
      onNotice(t.cancelled, "success");
    } catch (error) {
      onNotice(error.message, "error");
    } finally {
      setCanceling("");
    }
  }
  if (!isAuthenticated) return <SignInPrompt t={t} onSignIn={onRequireAuth} />;
  return (
    <section className="content-page" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="page-intro"><span className="overline">KOTHAR / {t.account}</span><h1>{t.ordersTitle}</h1><p>{t.ordersIntro}</p></div>
      {orders.length ? <div className="orders-grid">{orders.map((order) => <OrderCard key={getId(order)} order={order} lang={lang} t={t} onCancel={cancelOrder} canceling={canceling === getId(order)} />)}</div> : <div className="empty-state"><span className="empty-state-mark">○</span><h2>{t.noOrders}</h2></div>}
      {canceling && <span className="visually-hidden" role="status">{t.placingOrder}</span>}
    </section>
  );
}

export function SignInPrompt({ t, onSignIn }) {
  return <section className="sign-in-prompt"><span className="prompt-icon"><Glyph name="lock" size={22} /></span><h2>{t.signInToContinue}</h2><p>{t.authPrompt}</p><button className="button button-dark" onClick={onSignIn}>{t.signIn}<Glyph name="arrow" size={17} /></button></section>;
}
