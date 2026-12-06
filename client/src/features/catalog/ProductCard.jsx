import { useState } from "react";
import { Glyph, Artwork } from "../../components/Artwork.jsx";
import { money } from "../../lib/format.js";

export default function ProductCard({ product, lang, t, onAdd }) {
  const [added, setAdded] = useState(false);
  const title = lang === "ar" ? product.nameAr : product.nameEn;
  const description = lang === "ar" ? product.descriptionAr : product.descriptionEn;
  const categoryName = t[product.category] ?? t.custom;
  function addProduct() {
    onAdd(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  }
  return (
    <article className="product-card">
      <div className={`product-image product-tone-${product.category}`}>
        {product.featured && <span className="product-featured">{t.featured}</span>}
        <Artwork style={product.imageStyle} />
        <button className="product-add" onClick={addProduct} disabled={!product.inventory} aria-label={`${t.add}: ${title}`}>
          {product.inventory ? <Glyph name={added ? "plus" : "bag"} size={18} /> : t.outOfStock}
        </button>
      </div>
      <div className="product-category">{categoryName}</div>
      <div className="product-card-title"><h3>{title}</h3><span>{money(product.priceSyp, lang)}</span></div>
      <p className="product-description">{description}</p>
      <div className="product-card-foot">
        <span className={product.inventory < 4 ? "stock-low" : ""}>{product.inventory} {t.left}</span>
        <button className={`text-add ${added ? "text-added" : ""}`} onClick={addProduct} disabled={!product.inventory}>
          {product.inventory ? (added ? t.added : t.add) : t.outOfStock}
        </button>
      </div>
    </article>
  );
}
