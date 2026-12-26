"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase";

export function AuthScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit() {
    const supabase = getSupabase();
    if (!supabase) {
      setMessage("Přihlášení teď není dostupné.");
      return;
    }
    if (!email.trim() || password.length < 6) {
      setMessage("Zadej e-mail a heslo alespoň na 6 znaků.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        onSignedIn();
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) onSignedIn();
        else setMessage("Účet je založený. Pokud ti přišel e-mail, potvrď ho a pak se přihlas.");
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : "";
      if (text.toLowerCase().includes("invalid")) setMessage("E-mail nebo heslo nesedí.");
      else if (text.toLowerCase().includes("already")) setMessage("Tenhle e-mail už účet má. Zkus se přihlásit.");
      else setMessage("Přihlášení se nepovedlo. Zkus to prosím znovu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="app" className="auth-app">
      <div className="auth-card">
        <div className="auth-kicker">Můj Šatník</div>
        <h1>{mode === "login" ? "Přihlášení" : "Vytvořit účet"}</h1>
        <p>
          {mode === "login"
            ? "Přihlas se e-mailem a heslem. Šatník se ti pak ukáže stejně na telefonu i na počítači."
            : "Založ si účet e-mailem a heslem. Pak se šatník uloží jen pro tebe."}
        </p>
        <div className="form-group">
          <label className="form-label">E-mail</label>
          <input className="form-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tvuj@email.cz" />
        </div>
        <div className="form-group">
          <label className="form-label">Heslo</label>
          <input className="form-input" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="alespoň 6 znaků" />
        </div>
        {message && <div className="auth-message">{message}</div>}
        <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={submit}>
          {busy ? "Chvilku…" : mode === "login" ? "Přihlásit se" : "Vytvořit účet"}
        </button>
        <button
          className="auth-switch"
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setMessage("");
          }}
        >
          {mode === "login" ? "Ještě nemáš účet? Vytvořit účet" : "Už máš účet? Přihlásit se"}
        </button>
      </div>
    </div>
  );
}
