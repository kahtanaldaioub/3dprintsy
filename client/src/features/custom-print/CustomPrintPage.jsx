import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Artwork, Glyph } from "../../components/Artwork.jsx";
import { SignInPrompt } from "../orders/OrdersPage.jsx";
import { getId } from "../../lib/format.js";

const ModelViewer = lazy(() => import("../../ModelViewer.jsx"));

function PrintabilityReport({ analysis, lang }) {
  if (!analysis) return null;
  const status = analysis.status === "pass" ? "READY TO REVIEW" : analysis.status === "fail" ? "ACTION NEEDED" : "REVIEW";
  return <section className="analysis-report"><div className="report-head"><span className={`analysis-status analysis-${analysis.status}`}>{status}</span><p>{analysis.summary}</p></div><div className="analysis-stats"><div><span>SIZE · MM</span><strong>{analysis.dimensions_mm.map((dimension) => Number(dimension).toFixed(1)).join(" × ")}</strong></div><div><span>TRIANGLES</span><strong>{Number(analysis.triangle_count).toLocaleString()}</strong></div><div><span>WATERTIGHT</span><strong>{analysis.is_watertight ? "Yes" : "No"}</strong></div></div>{analysis.issues?.map((issue) => <div className="analysis-issue" key={issue.code}><span className={`issue-dot issue-${issue.severity}`} /><div><strong>{issue.title}</strong><p>{issue.detail}</p></div></div>)}</section>;
}

export default function CustomPrintPage({ api, token, user, lang, t, onRequireAuth, onNotice, reloadOrders }) {
  const [models, setModels] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [material, setMaterial] = useState("PLA");
  const [color, setColor] = useState("Natural");
  const [quantity, setQuantity] = useState(1);
  const [postProcessing, setPostProcessing] = useState(false);
  const [notes, setNotes] = useState("");
  const [designBrief, setDesignBrief] = useState("");
  const [designMaterial, setDesignMaterial] = useState("PLA");
  const [designQuantity, setDesignQuantity] = useState(1);
  const [designColor, setDesignColor] = useState("Natural");
  const [designNotes, setDesignNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [working, setWorking] = useState("");
  const [designBusy, setDesignBusy] = useState(false);
  const fileInput = useRef(null);
  const selectedModel = models.find((model) => getId(model) === selectedId);
  const loadModels = useCallback(async () => {
    if (!token) return;
    const result = await api("/models", token);
    setModels(result.models);
    setSelectedId((current) => current || getId(result.models[0]) || "");
  }, [api, token]);
  useEffect(() => {
    loadModels().catch((error) => onNotice(error.message, "error"));
  }, [loadModels, onNotice]);
  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("model", file);
      const result = await api("/models", token, { method: "POST", body: form });
      setModels((current) => [result.model, ...current]);
      setSelectedId(getId(result.model));
      onNotice(result.message ?? t.uploadModel, "success");
    } catch (error) {
      onNotice(error.message, "error");
    } finally {
      setUploading(false);
    }
  }
  async function analyze() {
    if (!selectedModel) return;
    setWorking("analysis");
    try {
      await api(`/models/${getId(selectedModel)}/analyze`, token, { method: "POST" });
      await loadModels();
      onNotice(lang === "ar" ? "اكتمل فحص التصميم." : "Printability check complete.", "success");
    } catch (error) {
      onNotice(error.message, "error");
    } finally {
      setWorking("");
    }
  }
  async function submitPrint(event) {
    event.preventDefault();
    if (!selectedModel) {
      onNotice(t.noModel, "error");
      return;
    }
    setWorking("order");
    try {
      await api("/orders", token, {
        method: "POST",
        body: JSON.stringify({ modelId: getId(selectedModel), material, color, quantity: Number(quantity), postProcessing, notes })
      });
      await reloadOrders();
      setNotes("");
      onNotice(t.printRequested, "success");
    } catch (error) {
      onNotice(error.message, "error");
    } finally {
      setWorking("");
    }
  }
  async function submitDesignRequest(event) {
    event.preventDefault();
    setDesignBusy(true);
    try {
      await api("/orders/custom-design", token, {
        method: "POST",
        body: JSON.stringify({
          designBrief,
          material: designMaterial,
          quantity: Number(designQuantity),
          color: designColor,
          notes: designNotes
        })
      });
      await reloadOrders();
      setDesignBrief("");
      setDesignNotes("");
      onNotice(t.designRequestSubmitted, "success");
    } catch (error) {
      onNotice(error.message, "error");
    } finally {
      setDesignBusy(false);
    }
  }
  if (!token || !user) return <SignInPrompt t={t} onSignIn={onRequireAuth} />;
  return (
    <section className="content-page custom-page" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="page-intro"><span className="overline">KOTHAR / {t.customPrint}</span><h1>{t.customTitle}</h1><p>{t.customIntro}</p></div>
      <div className="custom-layout">
        <div className="custom-model-panel">
          <div className="panel-title"><span className="panel-index">01</span><h2>{t.uploadModel}</h2><span className="upload-hint">{t.modelLimit}</span></div>
          <div className="upload-inline"><div><strong>{uploading ? t.placingOrder : t.uploadModel}</strong><small>{t.modelLimit}</small></div><button className="button button-outline" onClick={() => fileInput.current?.click()} disabled={uploading}>{t.chooseFile}</button><input ref={fileInput} className="visually-hidden" type="file" accept=".stl,.obj,model/stl,text/plain" onChange={upload} /></div>
          {models.length > 0 && <label className="field-label">{t.currentModel}<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{models.map((model) => <option key={getId(model)} value={getId(model)}>{model.originalName}</option>)}</select></label>}
          {selectedModel ? <Suspense fallback={<div className="custom-viewer">{t.loadingProducts}</div>}><ModelViewer model={selectedModel} token={token} /></Suspense> : <div className="custom-viewer custom-viewer-empty"><span className="empty-cube">◇</span><span>{t.noModel}</span></div>}
          {selectedModel?.analysis && <PrintabilityReport analysis={selectedModel.analysis} lang={lang} />}
          {selectedModel && <button className="button button-outline check-button" disabled={working === "analysis"} onClick={analyze}>{working === "analysis" ? t.placingOrder : selectedModel.analysis ? t.runAgain : t.checkPrintability}<Glyph name="arrow" size={16} /></button>}
          <div className="custom-service-note"><span>✳</span>{t.customParts}</div>
        </div>
        <form className="custom-options" onSubmit={submitPrint}>
          <div className="panel-title"><span className="panel-index">02</span><h2>{t.modelOptions}</h2></div>
          <label className="field-label">{t.material}<select value={material} onChange={(event) => setMaterial(event.target.value)}>{["PLA", "PETG", "ABS", "TPU", "Resin"].map((item) => <option key={item}>{item}</option>)}</select></label>
          <div className="custom-fields-two"><label className="field-label">{t.color}<input value={color} onChange={(event) => setColor(event.target.value)} maxLength={40} /></label><label className="field-label">{t.quantity}<input type="number" min="1" max="100" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label></div>
          <label className="custom-check"><input type="checkbox" checked={postProcessing} onChange={(event) => setPostProcessing(event.target.checked)} />{t.postProcessing}</label>
          <label className="field-label">{t.notes}<textarea rows={4} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={t.notesHint} /></label>
          <div className="quote-note">{t.quoteNote}</div>
          <button className="button button-dark button-wide" disabled={!selectedModel || working === "order"}>{working === "order" ? t.placingOrder : t.requestPrint}<Glyph name="arrow" size={17} /></button>
        </form>
      </div>
      <form className="design-request-form" onSubmit={submitDesignRequest}>
        <div className="design-request-copy"><span className="overline">{t.customDesign}</span><h2>{t.needDesign}</h2><p>{t.customParts}</p></div>
        <div className="design-request-fields">
          <label className="field-label">{t.designBriefLabel}<textarea value={designBrief} onChange={(event) => setDesignBrief(event.target.value)} minLength={20} maxLength={1200} rows={4} placeholder={t.designBriefHint} required /></label>
          <div className="custom-fields-two"><label className="field-label">{t.material}<select value={designMaterial} onChange={(event) => setDesignMaterial(event.target.value)}>{["PLA", "PETG", "ABS", "TPU", "Resin"].map((item) => <option key={item}>{item}</option>)}</select></label><label className="field-label">{t.quantity}<input type="number" min="1" max="100" value={designQuantity} onChange={(event) => setDesignQuantity(event.target.value)} required /></label></div>
          <label className="field-label">{t.color}<input value={designColor} onChange={(event) => setDesignColor(event.target.value)} maxLength={40} /></label>
          <label className="field-label">{t.notes}<textarea value={designNotes} onChange={(event) => setDesignNotes(event.target.value)} maxLength={1000} rows={2} placeholder={t.notesHint} /></label>
          <button className="button button-dark" disabled={designBusy}>{designBusy ? t.placingOrder : t.needDesign}<Glyph name="arrow" size={17} /></button>
        </div>
      </form>
    </section>
  );
}
