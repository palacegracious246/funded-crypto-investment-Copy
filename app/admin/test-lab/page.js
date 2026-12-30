"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const ASSETS = ["BTC", "ETH", "USDT", "USDC"];

export default function PrivateTestLab() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");
  const [asset, setAsset] = useState("USDT");
  const [amount, setAmount] = useState("100");
  const [kind, setKind] = useState("deposit");
  const [balance, setBalance] = useState(10000);
  const [requests, setRequests] = useState([]);
  const [events, setEvents] = useState([]);
  const [planAmount, setPlanAmount] = useState("1000");
  const [planDays, setPlanDays] = useState("30");

  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      try {
        const authResult = await Promise.race([
          supabase.auth.getUser(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Administrator sign-in check timed out. Check the Preview deployment's Supabase environment variables and network access.")), 15000)
          )
        ]);
        const { data: { user }, error: authError } = authResult;
        if (authError) throw authError;
        if (!user) {
          router.replace("/login");
          return;
        }

        const profileResult = await Promise.race([
          supabase
            .from("profiles")
            .select("role, approval_status")
            .eq("id", user.id)
            .maybeSingle(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Administrator profile check timed out. Please try again.")), 15000)
          )
        ]);
        const { data: profile, error: profileError } = profileResult;
        if (profileError) throw profileError;
        if (!active) return;
        if (profile?.role !== "admin" || profile?.approval_status !== "approved") {
          setError("Administrator access is required. Your profile must have role=admin and approval_status=approved.");
          return;
        }
        setAuthorized(true);
      } catch (checkError) {
        if (active) setError(checkError?.message || "Unable to verify administrator access.");
      } finally {
        if (active) setChecking(false);
      }
    }
    checkAdmin();
    return () => { active = false; };
  }, [router]);

  const projected = useMemo(() => {
    const principal = Number(planAmount);
    const days = Number(planDays);
    if (!Number.isFinite(principal) || !Number.isFinite(days) || principal <= 0 || days <= 0) return null;
    return principal * (1 + 0.02 * days / 30);
  }, [planAmount, planDays]);

  function addEvent(message) {
    setEvents((items) => [{ id: crypto.randomUUID(), message, at: new Date().toLocaleString() }, ...items]);
  }

  function submitRequest(event) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || value > 1000000) {
      setError("Enter a valid test amount between 0 and 1,000,000.");
      return;
    }
    const request = { id: crypto.randomUUID(), kind, asset, amount: value, status: "pending" };
    setRequests((items) => [request, ...items]);
    addEvent("Created simulated " + kind + " request for " + value + " " + asset + ".");
    setError("");
  }

  function reviewRequest(request, decision) {
    if (decision === "approved") {
      if (request.kind === "withdrawal" && request.asset === "USDT" && request.amount > balance) {
        setError("Insufficient simulated USDT balance. Request remains pending.");
        return;
      }
      if (request.asset === "USDT") {
        setBalance((current) => current + (request.kind === "deposit" ? request.amount : -request.amount));
      }
    }
    setRequests((items) => items.map((item) => item.id === request.id ? { ...item, status: decision } : item));
    addEvent("Marked simulated " + request.kind + " request " + decision + " (" + request.amount + " " + request.asset + "). No funds moved.");
    setError("");
  }

  function simulatePlan(event) {
    event.preventDefault();
    if (!projected || Number(planAmount) > 1000000 || Number(planDays) > 365) {
      setError("Enter a valid test principal and duration (1–365 days).");
      return;
    }
    addEvent("Calculated illustrative-only plan: " + Number(planAmount).toFixed(2) + " USDT over " + planDays + " days; hypothetical value " + projected.toFixed(2) + " USDT at a sample 2% per 30 days. Not an offer or promised return.");
    setError("");
  }

  if (checking) return <main style={styles.page}>Checking administrator access…</main>;
  if (!authorized) return <main style={styles.page}><h1>Access denied</h1><p>{error}</p></main>;

  return (
    <main style={styles.page}>
      <div style={styles.wrap}>
        <p style={styles.flag}>PRIVATE ADMIN TEST ENVIRONMENT · SIMULATED ONLY</p>
        <h1>Transaction & Investment Test Lab</h1>
        <p style={styles.warning}>All figures and actions on this page are temporary browser-session simulations. Nothing is saved to Supabase, no customer account is changed, no wallet is connected, and no blockchain transaction or investment is performed.</p>

        <section style={styles.card}>
          <h2>Simulated USDT balance</h2>
          <div style={styles.balance}>{balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</div>
          <small>Demo starting balance: 10,000 USDT. Resets when this page session is refreshed.</small>
        </section>

        <section style={styles.card}>
          <h2>Create a test request</h2>
          <form onSubmit={submitRequest} style={styles.form}>
            <label>Request type<select value={kind} onChange={(e) => setKind(e.target.value)} style={styles.input}><option value="deposit">Simulated deposit</option><option value="withdrawal">Simulated withdrawal</option></select></label>
            <label>Asset<select value={asset} onChange={(e) => setAsset(e.target.value)} style={styles.input}>{ASSETS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Amount<input type="number" min="0.00000001" max="1000000" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} style={styles.input} /></label>
            <button style={styles.button} type="submit">Create simulated request</button>
          </form>
        </section>

        <section style={styles.card}>
          <h2>Review test requests</h2>
          {requests.length === 0 ? <p>No simulated requests yet.</p> : requests.map((request) => (
            <article key={request.id} style={styles.item}>
              <strong>{request.kind.toUpperCase()} · {request.amount} {request.asset}</strong>
              <p>Status: {request.status}</p>
              {request.status === "pending" && <div style={styles.actions}><button style={styles.button} onClick={() => reviewRequest(request, "approved")}>Approve simulation</button><button style={styles.secondary} onClick={() => reviewRequest(request, "rejected")}>Reject simulation</button></div>}
            </article>
          ))}
        </section>

        <section style={styles.card}>
          <h2>Illustrative investment calculator</h2>
          <p>This is a math demonstration only. The sample 2% per 30 days is arbitrary and is not a real plan, forecast, offer, or guaranteed return.</p>
          <form onSubmit={simulatePlan} style={styles.form}>
            <label>Hypothetical principal (USDT)<input type="number" min="1" max="1000000" value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} style={styles.input} /></label>
            <label>Duration (days)<input type="number" min="1" max="365" value={planDays} onChange={(e) => setPlanDays(e.target.value)} style={styles.input} /></label>
            <p>Illustrative value at sample rate: <strong>{projected ? projected.toFixed(2) + " USDT" : "—"}</strong></p>
            <button style={styles.button} type="submit">Add calculation to test log</button>
          </form>
        </section>

        {error && <p style={styles.error}>{error}</p>}
        <section style={styles.card}>
          <h2>Session activity log</h2>
          {events.length === 0 ? <p>No test activity yet.</p> : events.map((event) => <p key={event.id} style={styles.log}><small>{event.at}</small><br />{event.message}</p>)}
        </section>
        <button style={styles.secondary} onClick={() => router.push("/admin")}>Back to administrator dashboard</button>
      </div>
    </main>
  );
}

const styles = {
  page: { minHeight: "100vh", background: "#071426", color: "#fff", padding: "28px 16px", fontFamily: "Arial, sans-serif" },
  wrap: { maxWidth: 850, margin: "0 auto" },
  flag: { color: "#e8bd65", fontWeight: 700, letterSpacing: 1, fontSize: 12 },
  warning: { background: "#3a2b16", border: "1px solid #9a7130", padding: 16, borderRadius: 10, lineHeight: 1.6 },
  card: { background: "#10223a", border: "1px solid #263d57", borderRadius: 12, padding: 20, margin: "18px 0" },
  balance: { fontSize: 32, fontWeight: 700, color: "#e8bd65", margin: "12px 0" },
  form: { display: "grid", gap: 14 },
  input: { display: "block", width: "100%", boxSizing: "border-box", marginTop: 7, padding: 12, borderRadius: 7, border: "1px solid #40536b", background: "#071426", color: "#fff" },
  button: { padding: "11px 15px", border: 0, borderRadius: 7, background: "#d6ad59", color: "#071426", fontWeight: 700, cursor: "pointer" },
  secondary: { padding: "11px 15px", border: "1px solid #63758a", borderRadius: 7, background: "transparent", color: "#fff", cursor: "pointer" },
  item: { borderTop: "1px solid #40536b", padding: "14px 0" },
  actions: { display: "flex", gap: 10, flexWrap: "wrap" },
  error: { color: "#ffb4b4", background: "#49232b", padding: 12, borderRadius: 8 },
  log: { borderBottom: "1px solid #40536b", paddingBottom: 10, lineHeight: 1.5 }
};
