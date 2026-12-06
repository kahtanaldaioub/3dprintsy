import { useEffect, useRef, useState } from "react";
import { Glyph, Artwork } from "../../components/Artwork.jsx";
import ProductCard from "./ProductCard.jsx";
import { categories } from "../../i18n/messages.js";

export default function ShopPage({
  lang,
  t,
  products,
  loadingProducts,
  productError,
  category,
  setCategory,
  search,
  setSearch,
  onRetry,
  onAdd,
  onCustom,
  onBrowse
}) {
  const heroVideo = useRef(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function updateMotionPreference(event) {
      setPrefersReducedMotion(event.matches);
      if (event.matches) heroVideo.current?.pause();
    }
    preference.addEventListener("change", updateMotionPreference);
    return () => preference.removeEventListener("change", updateMotionPreference);
  }, []);

  return (
    <main>
      <section className="hero-section">
        <video
          ref={heroVideo}
          className="hero-art"
          autoPlay={!prefersReducedMotion}
          loop
          muted
          playsInline
          preload={prefersReducedMotion ? "none" : "metadata"}
          poster="/kothar-forge-hero.svg?v=3"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src="/hero.mp4" type="video/mp4" />
        </video>
        <span className="hero-ember ember-one" aria-hidden="true" />
        <span className="hero-ember ember-two" aria-hidden="true" />
        <span className="hero-ember ember-three" aria-hidden="true" />
        <div className="hero-copy">
          <span className="overline">{t.heroKicker}</span>
          <h1>{t.heroTitle}</h1>
          <p>{t.heroBody}</p>
          <div className="hero-actions">
            <button className="button button-light hero-button" onClick={onBrowse}>
              {t.browse}<Glyph name="arrow" size={18} />
            </button>
            <button className="button button-hero-outline" onClick={onCustom}>{t.customLink}<Glyph name="arrow" size={17} /></button>
          </div>
          <div className="hero-trust"><span className="trust-mark">✓</span>{t.heroTrust}</div>
        </div>
        <button className="hero-scroll" onClick={() => document.getElementById("services")?.scrollIntoView({ behavior: "smooth" })}>
          <span className="scroll-cue-line" />
          {t.scrollCue}
          <Glyph name="chevron" size={15} />
        </button>
      </section>
      <section className="service-options" id="services">
        <div className="service-heading">
          <div><span className="overline">{t.servicesKicker}</span><h2>{t.servicesTitle}</h2><p>{t.servicesBody}</p></div>
          <span className="collection-index">01 <i>/</i> 03</span>
        </div>
        <div className="service-grid">
          <article className="service-card">
            <div className="service-card-art service-art-shop"><Artwork style="vase" /></div>
            <div className="service-card-copy"><span className="service-index">01 / COLLECTION</span><h3>{t.serviceShopTitle}</h3><p>{t.serviceShopBody}</p><button className="text-add" onClick={onBrowse}>{t.serviceActionShop}<Glyph name="arrow" size={15} /></button></div>
          </article>
          <article className="service-card">
            <div className="service-card-art service-art-file"><Artwork style="custom" /><span className="file-mark">STL<br />OBJ</span></div>
            <div className="service-card-copy"><span className="service-index">02 / YOUR FILE</span><h3>{t.serviceFileTitle}</h3><p>{t.serviceFileBody}</p><button className="text-add" onClick={onCustom}>{t.serviceActionCustom}<Glyph name="arrow" size={15} /></button></div>
          </article>
          <article className="service-card">
            <div className="service-card-art service-art-design"><Artwork style="lamp" /></div>
            <div className="service-card-copy"><span className="service-index">03 / YOUR IDEA</span><h3>{t.serviceDesignTitle}</h3><p>{t.serviceDesignBody}</p><button className="text-add" onClick={onCustom}>{t.serviceActionCustom}<Glyph name="arrow" size={15} /></button></div>
          </article>
        </div>
      </section>
      <section className="collection-section" id="collection">
        <div className="collection-heading">
          <div><span className="overline">{t.collectionKicker}</span><h2>{t.collectionTitle}</h2><p>{t.collectionBody}</p></div>
          <span className="collection-index">01 <i>/</i> 04</span>
        </div>
        <div className="catalog-tools">
          <div className="category-pills" role="group" aria-label={t.category}>
            {categories.map((item) => <button key={item} className={category === item ? "category-active" : ""} onClick={() => setCategory(item)}>{t[item]}</button>)}
          </div>
          <label className="search-field"><Glyph name="search" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} aria-label={t.search} /></label>
        </div>
        {productError && <div className="catalog-error" role="alert">{t.productError} <button onClick={onRetry}>{t.tryAgain}</button></div>}
        {loadingProducts ? <div className="catalog-loading">{t.loadingProducts}</div> : products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product._id ?? product.id} product={product} lang={lang} t={t} onAdd={onAdd} />)}</div> : <div className="catalog-empty">{t.noProducts}</div>}
        <p className="catalog-price-note">{t.priceFrom}</p>
      </section>
      <section className="process-section">
        <div className="process-inner">
          <div className="process-heading"><span className="overline">{t.processKicker}</span><h2>{t.processTitle}</h2></div>
          <div className="process-steps">
            <article><span className="process-number">01</span><h3>{t.processStepOne}</h3><p>{t.processStepOneBody}</p></article>
            <article><span className="process-number">02</span><h3>{t.processStepTwo}</h3><p>{t.processStepTwoBody}</p></article>
            <article><span className="process-number">03</span><h3>{t.processStepThree}</h3><p>{t.processStepThreeBody}</p></article>
          </div>
          <div className="materials-row"><span className="overline">{t.materialsKicker}</span><div className="material-tags"><span>PLA</span><span>PETG</span><span>ABS</span><span>TPU</span><span>Resin</span></div><p>{t.materialsBody}</p></div>
          <div className="process-cta"><div><span className="overline">{t.customPrint}</span><h3>{t.processCtaTitle}</h3></div><button className="button button-light" onClick={onCustom}>{t.serviceActionCustom}<Glyph name="arrow" size={17} /></button></div>
        </div>
      </section>
    </main>
  );
}
