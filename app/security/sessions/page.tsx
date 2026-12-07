"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Link from "next/link";
import { ArrowLeft, Monitor, RefreshCw, ShieldCheck, Smartphone, Trash2 } from "lucide-react";

type SessionItem = { id: string; createdAt: string; expiresAt: string; revokedAt: string | null; device: string; current: boolean; active: boolean };

export default function SessionSecurityPage() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/auth/sessions", { cache: "no-store" });
      if (response.status === 401) { window.location.replace("/account"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load sessions");
      setSessions(Array.isArray(data.sessions) ? data.sessions : []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load sessions"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function revoke(session: SessionItem) {
    if (session.current || !session.active || !window.confirm("Sign out this device? It will need to log in again.")) return;
    setBusyId(session.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/auth/sessions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: session.id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not revoke this session");
      setNotice("Device signed out."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not revoke this session"); }
    finally { setBusyId(""); }
  }
  return <main style={{ minHeight: "100vh", background: "#0d1018", color: "#f0f2fa", padding: "28px 18px", fontFamily: "DM Sans, sans-serif" }}>
    <div style={{ width: "100%", maxWidth: 760, margin: "0 auto" }}>
      <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#b9abff", textDecoration: "none", marginBottom: 28 }}><ArrowLeft size={17}/> Back to UCENO</Link>
      <header style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 24 }}>
        <span style={{ width: 48, height: 48, borderRadius: 15, display: "grid", placeItems: "center", background: "#9b8cff20", color: "#b9abff" }}><ShieldCheck size={25}/></span>
        <div><p style={{ margin: 0, color: "#9b8cff", fontSize: 11, letterSpacing: 1.5, fontWeight: 700 }}>ACCOUNT SECURITY</p><h1 style={{ margin: "5px 0 0", fontSize: 27 }}>Your signed-in devices</h1></div>
      </header>
      <p style={{ color: "#a6adc0", lineHeight: 1.6, marginBottom: 22 }}>Review recent sessions on your UCENO account. Signing out a device revokes its session immediately; that device must log in again.</p>
      <section style={{ border: "1px solid #ffffff18", borderRadius: 18, background: "#151a26", overflow: "hidden" }}>
        <div style={{ padding: "17px 18px", borderBottom: "1px solid #ffffff12", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <strong>Recent sessions</strong><button onClick={() => void load()} disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #ffffff20", borderRadius: 9, padding: "8px 10px", color: "#d9d3ff", background: "#ffffff08" }}><RefreshCw size={14}/> Refresh</button>
        </div>
        {loading ? <p style={{ padding: 20, color: "#9aa2b5" }}>Loading sessions…</p> : sessions.length === 0 ? <p style={{ padding: 20, color: "#9aa2b5" }}>No session records were found.</p> : sessions.map(session => <article key={session.id} style={{ display: "flex", alignItems: "center", gap: 13, padding: "17px 18px", borderBottom: "1px solid #ffffff0d" }}>
          <span style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 12, display: "grid", placeItems: "center", background: "#ffffff0b", color: "#b9abff" }}>{session.device.toLowerCase().includes("mobile") ? <Smartphone size={19}/> : <Monitor size={19}/>}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}><strong>{session.device}</strong>{session.current && <span style={{ fontSize: 10, color: "#8de0c0", border: "1px solid #8de0c044", borderRadius: 20, padding: "3px 7px" }}>This device</span>}{!session.active && <span style={{ fontSize: 10, color: "#a6adc0", border: "1px solid #ffffff25", borderRadius: 20, padding: "3px 7px" }}>{session.revokedAt ? "Signed out" : "Expired"}</span>}</div>
            <p style={{ margin: "5px 0 0", color: "#8d95a9", fontSize: 12 }}>Signed in {new Date(session.createdAt).toLocaleString()} · Expires {new Date(session.expiresAt).toLocaleDateString()}</p>
          </div>
          {session.active && !session.current && <button onClick={() => void revoke(session)} disabled={busyId === session.id} aria-label="Sign out this device" style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid #e68b8b55", borderRadius: 9, padding: "8px 10px", color: "#f0a3a3", background: "#e68b8b0c", whiteSpace: "nowrap" }}>{busyId === session.id ? "Signing out…" : <><Trash2 size={14}/> Sign out</>}</button>}
        </article>)}
      </section>
      <p style={{ color: "#7f899e", fontSize: 12, lineHeight: 1.6, marginTop: 15 }}>Device labels are estimated from the browser’s User-Agent and may be inaccurate. UCENO does not display IP addresses or location here.</p>
      {error && <p role="alert" style={{ color: "#ffaaaa", marginTop: 16 }}>{error}</p>}{notice && <p role="status" style={{ color: "#8de0c0", marginTop: 16 }}>{notice}</p>}
    </div>
  </main>;
}
