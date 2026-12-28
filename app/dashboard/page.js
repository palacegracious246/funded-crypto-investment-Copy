
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function CustomerDashboard() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadDashboard() {
      const { data: { user }, error: authError } =
        await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data: account, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, email, role, approval_status")
        .eq("id", user.id)
        .single();

      if (profileError || !account) {
        setMessage("Unable to load your account profile.");
        setLoading(false);
        return;
      }

      if (account.role !== "customer") {
        setMessage("This dashboard is for customer accounts only.");
        setLoading(false);
        return;
      }

      if (account.approval_status !== "approved") {
        setMessage("Your account is awaiting administrator approval.");
        setProfile(account);
        setLoading(false);
        return;
      }

      const { data: requests, error: requestError } = await supabase
        .from("transaction_requests")
        .select("id, request_type, asset, amount, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (requestError) {
        setMessage("Your account loaded, but transaction history is unavailable.");
      }

      setProfile(account);
      setTransactions(requests || []);
      setLoading(false);
    }

    loadDashboard();
  }, [router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return <main style={styles.page}>Loading your account...</main>;
  }

  if (message) {
    return (
      <main style={styles.page}>
        <section style={styles.card}>
          <h1>Funded Crypto Investment</h1>
          <p>{message}</p>
          <button style={styles.button} onClick={handleLogout}>
            Log Out
          </button>
        </section>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1>Funded Crypto Investment</h1>
          <p>Customer Dashboard</p>
        </div>
        <button style={styles.button} onClick={handleLogout}>
          Log Out
        </button>
      </header>

      <section style={styles.card}>
        <h2>Welcome, {profile?.full_name || "Customer"}</h2>
        <p>{profile?.email}</p>
        <p>Account status: Approved</p>
      </section>

      <h2>Supported Cryptocurrencies</h2>

      <section style={styles.grid}>
        {["BTC", "ETH", "USDT", "USDC"].map((asset) => (
          <div style={styles.asset} key={asset}>
            <h3>{asset}</h3>
            <p>Available for demo account tracking</p>
          </div>
        ))}
      </section>

      <section style={styles.card}>
        <h2>Transaction History</h2>

        {transactions.length === 0 ? (
          <p>No transaction requests yet.</p>
        ) : (
          transactions.map((item) => (
            <div style={styles.transaction} key={item.id}>
              <strong>{item.request_type.toUpperCase()}</strong>
              <p>{item.amount} {item.asset}</p>
              <p>Status: {item.status}</p>
              <small>
                {new Date(item.created_at).toLocaleDateString()}
              </small>
            </div>
          ))
        )}
      </section>

      <p style={styles.notice}>
        Demo platform: no real deposits, withdrawals, or investment
        balances are available.
      </p>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#07111f",
    color: "#ffffff",
    padding: "30px 20px",
    fontFamily: "Arial, sans-serif",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "15px",
    marginBottom: "30px",
  },
  card: {
    background: "#111f33",
    padding: "24px",
    borderRadius: "14px",
    marginBottom: "25px",
    border: "1px solid #263b56",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "15px",
    marginBottom: "25px",
  },
  asset: {
    background: "#111f33",
    padding: "20px",
    borderRadius: "12px",
    border: "1px solid #263b56",
  },
  transaction: {
    padding: "14px 0",
    borderBottom: "1px solid #263b56",
  },
  button: {
    background: "#d6ad55",
    color: "#07111f",
    padding: "12px 20px",
    border: "none",
    borderRadius: "7px",
    cursor: "pointer",
    fontWeight: "bold",
  },
  notice: {
    color: "#aab8ca",
    fontSize: "13px",
    marginTop: "25px",
  },
};

