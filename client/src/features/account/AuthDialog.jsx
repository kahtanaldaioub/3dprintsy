import { useState } from "react";
import { Glyph } from "../../components/Artwork.jsx";

export default function AuthDialog({ api, onClose, onSignedIn, lang, t }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api(`/auth/${mode}`, null, {
        method: "POST",
        body: JSON.stringify({ name, email, password })
      });
      onSignedIn(result);
      onClose();
    } catch (requestError) {
      setError(requestError.message || t.authError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title" dir={lang === "ar" ? "rtl" : "ltr"}>
        <button className="icon-button dialog-close" onClick={onClose} aria-label={t.close}><Glyph name="close" /></button>
        <span className="overline">{t.account}</span>
        <h2 id="auth-title">{mode === "login" ? t.loginTitle : t.registerTitle}</h2>
        <p className="muted-copy">{mode === "login" ? t.loginDescription : t.registerDescription}</p>
        <form className="stack-form" onSubmit={submit}>
          {mode === "register" && <label>{t.name}<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={80} /></label>}
          <label>{t.email}<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" required /></label>
          <label>{t.password}<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required />{mode === "register" && <small>{t.passwordHint}</small>}</label>
          {error && <div className="inline-error" role="alert">{error}</div>}
          <button className="button button-dark button-wide" disabled={busy}>{busy ? t.placingOrder : mode === "login" ? t.signIn : t.register}<Glyph name="arrow" size={17} /></button>
        </form>
        <p className="auth-switch">{mode === "login" ? t.noAccount : t.hasAccount}{" "}<button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? t.createAccount : t.backToSignIn}</button></p>
      </section>
    </div>
  );
}
