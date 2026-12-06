import { useState } from "react";
import { Artwork, Glyph } from "../../components/Artwork.jsx";
import { governorateArabic, governorateNames } from "../../i18n/messages.js";
import { getId, money } from "../../lib/format.js";

export default function CartDrawer({ lines, lang, t, onClose, onQuantity, onRemove, onCheckout, options, user, api, token, onOrderPlaced, onNotice }) {
  const [checkingOut, setCheckingOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recipientName, setRecipientName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("Latakia");
  const [city, setCity] = useState("Latakia");
  const [address, setAddress] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState("delivery");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [notes, setNotes] = useState("");
  const subtotal = lines.reduce((sum, line) => sum + line.product.priceSyp * line.quantity, 0);
  const cartInvalid = lines.some((line) => line.quantity > line.product.inventory || line.product.inventory < 1);
  const estimate = deliveryMethod === "pickup"
    ? options?.shipping?.pickup
    : governorate === "Latakia" ? options?.shipping?.local : options?.shipping?.interGovernorate;
  const fee = estimate?.feeSyp;
  const total = subtotal + (fee ?? 0);
  async function submitOrder(event) {
    event.preventDefault();
    if (!recipientName.trim() || !phone.trim() || !city.trim() || (deliveryMethod === "delivery" && !address.trim())) {
      setError(t.missingFields);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api("/orders/checkout", token, {
        method: "POST",
        body: JSON.stringify({
          items: lines.map((line) => ({ productId: getId(line.product), quantity: line.quantity })),
          shipping: { recipientName, phone, governorate, city, address, deliveryMethod },
          paymentMethod,
          notes
        })
      });
      onOrderPlaced(result.order);
    } catch (requestError) {
      setError(requestError.message || t.orderError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="dialog-scrim cart-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title" dir={lang === "ar" ? "rtl" : "ltr"}>
        <div className="drawer-heading"><div><span className="overline">{t.cart}</span><h2 id="cart-title">{checkingOut ? t.checkoutTitle : t.cart}</h2></div><button className="icon-button" onClick={onClose} aria-label={t.close}><Glyph name="close" /></button></div>
        {!checkingOut ? (
          <>
            <div className="cart-lines">
              {lines.length === 0 ? <div className="cart-empty"><span className="empty-bag"><Glyph name="bag" size={25} /></span><p>{t.emptyCart}</p><button className="text-link" onClick={onClose}>{t.continueShopping} <Glyph name="arrow" size={16} /></button></div> : lines.map(({ product, quantity }) => (
                <article className="cart-line" key={getId(product)}>
                  <div className={`cart-thumb product-tone-${product.category}`}><Artwork style={product.imageStyle} /></div>
                  <div className="cart-line-main"><h3>{lang === "ar" ? product.nameAr : product.nameEn}</h3><span>{money(product.priceSyp, lang)}</span><div className="quantity-control"><button aria-label="Decrease quantity" onClick={() => quantity === 1 ? onRemove(product) : onQuantity(product, quantity - 1)}><Glyph name="minus" size={14} /></button><span>{quantity}</span><button aria-label="Increase quantity" disabled={quantity >= Math.min(product.inventory, 100)} onClick={() => onQuantity(product, quantity + 1)}><Glyph name="plus" size={14} /></button></div></div>
                  <button className="remove-line" onClick={() => onRemove(product)} aria-label={t.removeItem}><Glyph name="close" size={16} /></button>
                </article>
              ))}
            </div>
            {lines.length > 0 && <div className="cart-summary"><div className="summary-row"><span>{t.subtotal}</span><strong>{money(subtotal, lang)}</strong></div>{cartInvalid && <div className="inline-error">{t.stockChanged}</div>}<button className="button button-dark button-wide" disabled={cartInvalid} onClick={() => user ? setCheckingOut(true) : onCheckout()}>{t.checkout}<Glyph name="arrow" size={17} /></button><p><Glyph name="lock" size={14} /> {t.paymentNotice}</p></div>}
          </>
        ) : (
          <form className="checkout-form" onSubmit={submitOrder}>
            <button type="button" className="text-link checkout-back" onClick={() => setCheckingOut(false)}>← {t.cart}</button>
            <div className="checkout-section-title"><span>01</span><h3>{t.deliveryDetails}</h3></div>
            <label>{t.recipient}<input value={recipientName} onChange={(event) => setRecipientName(event.target.value)} maxLength={100} required /></label>
            <label>{t.phone}<input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" maxLength={40} required /></label>
            <div className="checkout-choice-row">
              <button type="button" className={`choice-card ${deliveryMethod === "delivery" ? "choice-selected" : ""}`} onClick={() => setDeliveryMethod("delivery")}><span className="choice-icon">↗</span><strong>{t.delivery}</strong><small>{t.serviceArea}</small></button>
              <button type="button" className={`choice-card ${deliveryMethod === "pickup" ? "choice-selected" : ""}`} onClick={() => setDeliveryMethod("pickup")}><span className="choice-icon">⌂</span><strong>{t.pickup}</strong><small>{t.pickupEstimate}</small></button>
            </div>
            <div className="checkout-fields-two">
              <label>{t.governorate}<select value={governorate} onChange={(event) => setGovernorate(event.target.value)}>{(options?.governorates ?? Object.keys(governorateNames)).map((place) => <option key={place} value={place}>{lang === "ar" ? governorateArabic[place] : place}</option>)}</select></label>
              <label>{t.city}<input value={city} onChange={(event) => setCity(event.target.value)} maxLength={100} required /></label>
            </div>
            {deliveryMethod === "delivery" && <label>{t.address}<textarea value={address} onChange={(event) => setAddress(event.target.value)} rows={2} maxLength={300} required /></label>}
            <div className="delivery-estimate"><span>{deliveryMethod === "pickup" ? t.pickupEstimate : t.estimatedTime}</span><strong>{estimate ? (deliveryMethod === "pickup" ? t.pickupEstimate : governorate === "Latakia" ? t.deliveryEstimateLocal : t.deliveryEstimateOther) : t.optionsLoading}</strong><span>{t.deliveryFee}</span><strong>{fee === undefined ? t.optionsLoading : fee ? money(fee, lang) : t.free}</strong></div>
            <div className="checkout-section-title"><span>02</span><h3>{t.payment}</h3></div>
            <label>{t.payment}<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>{(options?.paymentMethods ?? [{ id: "cod" }, { id: "sham_cash" }, { id: "bank_transfer" }]).map((method) => <option key={method.id} value={method.id}>{lang === "ar" ? method.nameAr ?? t[method.id] : method.nameEn ?? t[method.id]}</option>)}</select></label>
            <div className="payment-note">{t.paymentNotice}</div>
            <label>{t.orderNotes}<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} maxLength={1000} placeholder={t.orderNotesHint} /></label>
            {error && <div className="inline-error" role="alert">{error}</div>}
            {cartInvalid && <div className="inline-error" role="alert">{t.stockChanged}</div>}
            <div className="cart-total-row"><span>{t.subtotal}</span><strong>{money(subtotal, lang)}</strong></div>
            <div className="cart-total-row"><span>{t.deliveryFee}</span><strong>{fee === undefined ? t.optionsLoading : fee ? money(fee, lang) : t.free}</strong></div>
            <div className="cart-total-row total-grand"><span>{t.orderTotal}</span><strong>{estimate ? money(total, lang) : t.optionsUnavailable}</strong></div>
            <button className="button button-dark button-wide" disabled={busy || !estimate || cartInvalid}>{busy ? t.placingOrder : t.placeOrder}<Glyph name="arrow" size={17} /></button>
          </form>
        )}
      </aside>
    </div>
  );
}
