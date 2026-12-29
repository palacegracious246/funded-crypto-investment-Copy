
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function CustomerDashboard() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState("");

  // Protected accounting records
  const [balances, setBalances] = useState([]);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [balanceError, setBalanceError] = useState("");

  // Customer deposit-address records
  const [depositAddresses, setDepositAddresses] = useState([]);
  const [addressLoading, setAddressLoading] = useState(true);
  const [addressError, setAddressError] = useState("");

  // Live market data
  const [marketPrices, setMarketPrices] = useState(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState("");
  const [marketUpdatedAt, setMarketUpdatedAt] = useState(null);

  // Load customer account and protected records
  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          router.replace("/login");
          return;
        }

        const { data: account, error: profileError } =
          await supabase
            .from("profiles")
            .select("full_name, email, role, approval_status, account_frozen")
            .eq("id", user.id)
            .single();

        if (!active) return;

        if (profileError || !account) {
          setError("Unable to load your account profile.");
          setLoading(false);
          return;
        }

        if (account.role !== "customer") {
          setError("This dashboard is for customer accounts only.");
          setLoading(false);
          return;
        }

        setProfile({
          ...account,
          email: account.email || user.email,
        });

        if (account.approval_status !== "approved") {
          setLoading(false);
          return;
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.access_token) {
          setBalanceError("Please sign in again.");
          setBalanceLoading(false);
          setAddressError("Please sign in again.");
          setAddressLoading(false);
        } else {
          // Protected accounting records
          try {
            const balanceResponse = await fetch(
              "/api/accounting/balances",
              {
                method: "GET",
                headers: {
                  Authorization: `Bearer ${session.access_token}`,
                },
                cache: "no-store",
              }
            );

            const balanceData = await balanceResponse.json();

            if (!balanceResponse.ok) {
              throw new Error(
                balanceData.error ||
                  "Unable to load accounting records."
              );
            }

            if (!active) return;

            setBalances(balanceData.balances || []);
            setBalanceError("");
          } catch (err) {
            if (active) {
              setBalanceError(err.message);
            }
          } finally {
            if (active) {
              setBalanceLoading(false);
            }
          }

          // Customer-specific deposit-address records
          try {
            const { data: addressData, error: addressQueryError } =
              await supabase
                .from("customer_deposit_addresses")
                .select(
                  "id, asset, network, address, provider_name, status, created_at"
                )
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });

            if (addressQueryError) {
              throw addressQueryError;
            }

            if (!active) return;

            setDepositAddresses(addressData || []);
            setAddressError("");
          } catch {
            if (active) {
              setAddressError(
                "Your deposit-address information is temporarily unavailable."
              );
            }
          } finally {
            if (active) {
              setAddressLoading(false);
            }
          }
        }

        // Customer transaction request history
        const { data, error: transactionError } =
          await supabase
            .from("transaction_requests")
            .select(
              "id, request_type, asset, amount, status, created_at"
            )
            .eq("user_id", user.id)
            .order("created_at", { ascending: false });

        if (!active) return;

        if (transactionError) {
          setError(
            "Transaction history is temporarily unavailable."
          );
        } else {
          setTransactions(data || []);
        }

        setLoading(false);
      } catch {
        if (active) {
          setError("Unable to load your dashboard.");
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, [router]);

  // Load cryptocurrency prices and refresh every 60 seconds
  useEffect(() => {
    let active = true;

    async function loadMarketPrices() {
      try {
        const response = await fetch("/api/market", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            "Unable to retrieve current market prices."
          );
        }

        const data = await response.json();

        if (
          !data.BTC ||
          !data.ETH ||
          !data.USDT ||
          !data.USDC
        ) {
          throw new Error("Market data is incomplete.");
        }

        if (active) {
          setMarketPrices(data);
          setMarketUpdatedAt(new Date());
          setMarketError("");
          setMarketLoading(false);
        }
      } catch (err) {
        if (active) {
          setMarketError(err.message);
          setMarketLoading(false);
        }
      }
    }

    loadMarketPrices();

    const interval = setInterval(loadMarketPrices, 60000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className="loading">
        <div className="loader" />
        <p>Loading your account...</p>
      </main>
    );
  }

  if (error && !profile) {
    return <main className="loading">{error}</main>;
  }

  if (!profile) {
    return <main className="loading">Account unavailable.</main>;
  }

  if (profile.account_frozen) {
    return (
      <main className="loading">
        <div className="pending-card">
          <div className="brand-mark">FC</div>
          <h1>Funded Crypto Investment</h1>
          <h2>Account access restricted</h2>
          <p>
            Access to this customer account is currently restricted.
            Please contact support for assistance.
          </p>
          <button onClick={handleLogout}>Log Out</button>
        </div>
      </main>
    );
  }

  if (profile.approval_status !== "approved") {
    return (
      <main className="loading">
        <div className="pending-card">
          <div className="brand-mark">FC</div>
          <h1>Funded Crypto Investment</h1>
          <h2>Account awaiting approval</h2>
          <p>
            Your registration is being reviewed by our administrator.
          </p>
          <button onClick={handleLogout}>Log Out</button>
        </div>
      </main>
    );
  }

  const assets = [
    { symbol: "BTC", name: "Bitcoin", color: "#f7931a" },
    { symbol: "ETH", name: "Ethereum", color: "#8295ff" },
    { symbol: "USDT", name: "Tether", color: "#26a17b" },
    { symbol: "USDC", name: "USD Coin", color: "#2775ca" },
  ];

  function formatPrice(symbol, price) {
    if (typeof price !== "number") return "Unavailable";

    return price.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits:
        symbol === "BTC" || symbol === "ETH" ? 2 : 4,
      maximumFractionDigits:
        symbol === "BTC" || symbol === "ETH" ? 2 : 6,
    });
  }

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <a href="#overview" className="brand">
          <span className="brand-mark">FC</span>
          <span>
            <strong>FUNDED CRYPTO</strong>
            <small>INVESTMENT</small>
          </span>
        </a>

        <p className="nav-label">MENU</p>

        <nav>
          <a className="nav-link active" href="#overview">
            ▦ Overview
          </a>

          <a className="nav-link" href="#market">
            ◈ Crypto Market
          </a>

          <a className="nav-link" href="#portfolio">
            ▤ Portfolio
          </a>

          <a className="nav-link" href="#deposit-addresses">
            ◈ Deposit Addresses
          </a>

          <a className="nav-link" href="#transactions">
            ↔ Transactions
          </a>

          <a className="nav-link" href="#account">
            ⚙ Account Settings
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="support-box">
            <span>Need assistance?</span>
            <p>
              Contact our support team for account-related questions.
            </p>
          </div>

          <button className="logout" onClick={handleLogout}>
            ↪ Log Out
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <span className="eyebrow">CUSTOMER PORTAL</span>
            <h1>Dashboard</h1>
          </div>

          <div className="user-info">
            <div className="avatar">
              {(profile.full_name || "C")
                .charAt(0)
                .toUpperCase()}
            </div>

            <div>
              <strong>{profile.full_name || "Customer"}</strong>
              <small>Verified account approval</small>
            </div>
          </div>
        </header>

        <section id="overview" className="welcome">
          <div>
            <span className="eyebrow">ACCOUNT OVERVIEW</span>
            <h2>
              Welcome back, {profile.full_name || "Customer"}
            </h2>
            <p>
              Your customer account is approved and ready to explore.
            </p>
          </div>

          <span className="status">● Approved</span>
        </section>

        {error && <p className="notice">{error}</p>}

        <section className="stats">
          <div className="stat-card">
            <span>ACCOUNT STATUS</span>
            <h3 className="gold-text">Approved</h3>
            <small>Your registration is approved</small>
          </div>

          <div className="stat-card">
            <span>SUPPORTED ASSETS</span>
            <h3>04</h3>
            <small>Digital currencies available to explore</small>
          </div>

          <div className="stat-card">
            <span>TRANSACTION REQUESTS</span>
            <h3>{transactions.length}</h3>
            <small>Your recorded requests</small>
          </div>
        </section>

        {/* LIVE CRYPTO MARKET */}

        <section id="market" className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">DIGITAL ASSETS</span>
              <h2>Supported Cryptocurrencies</h2>
            </div>

            <span className="muted">60-second refresh</span>
          </div>

          {marketLoading && (
            <p className="market-message">
              Loading cryptocurrency prices...
            </p>
          )}

          {marketError && (
            <p className="market-error">{marketError}</p>
          )}

          <div className="asset-grid">
            {assets.map((asset) => {
              const market = marketPrices?.[asset.symbol];
              const price = market?.usd;
              const change = market?.usd_24h_change;

              return (
                <div className="asset-card" key={asset.symbol}>
                  <div
                    className="coin-icon"
                    style={{ background: asset.color }}
                  >
                    {asset.symbol.charAt(0)}
                  </div>

                  <div className="asset-details">
                    <h3>{asset.name}</h3>
                    <span>{asset.symbol}</span>

                    <strong className="asset-price">
                      {formatPrice(asset.symbol, price)}
                    </strong>

                    {typeof change === "number" && (
                      <span
                        className={
                          change >= 0
                            ? "price-change positive"
                            : "price-change negative"
                        }
                      >
                        {change >= 0 ? "+" : ""}
                        {change.toFixed(2)}% (24h)
                      </span>
                    )}
                  </div>

                  <div className="asset-status">Supported</div>
                </div>
              );
            })}
          </div>

          {marketUpdatedAt && (
            <p className="market-updated">
              Last retrieved: {marketUpdatedAt.toLocaleTimeString()}
            </p>
          )}
        </section>

        {/* PROTECTED ACCOUNTING RECORDS */}

        <section id="portfolio" className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ACCOUNTING RECORDS</span>
              <h2>Portfolio Overview</h2>
            </div>

            <span className="demo-label">DEMO ACCOUNTING</span>
          </div>

          <div className="portfolio-card">
            <div className="portfolio-icon">◈</div>

            <div className="portfolio-content">
              <h3>Customer Accounting Balances</h3>

              <p>
                These records are retrieved from the protected
                server-side accounting system. They are not
                evidence of real cryptocurrency holdings.
              </p>

              {balanceLoading && (
                <p>Loading accounting records...</p>
              )}

              {balanceError && (
                <p className="market-error">{balanceError}</p>
              )}

              {!balanceLoading &&
                !balanceError &&
                balances.length === 0 && (
                  <p>No accounting records are available yet.</p>
                )}

              {!balanceLoading &&
                !balanceError &&
                balances.map((item) => (
                  <div className="balance-row" key={item.asset}>
                    <strong>{item.asset}</strong>

                    <strong>
                      {Number(item.calculated_balance).toFixed(8)}
                    </strong>
                  </div>
                ))}

              <span className="demo-label">
                NO REAL-MONEY TRANSACTIONS · NO LIVE TRADING
              </span>
            </div>
          </div>
        </section>

        {/* CUSTOMER DEPOSIT ADDRESS INFORMATION */}

        <section id="deposit-addresses" className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ACCOUNT INFORMATION</span>
              <h2>Deposit Address Information</h2>
            </div>

            <span className="demo-label">READ-ONLY</span>
          </div>

          <div className="table-card deposit-card">
            <p className="deposit-description">
              This section displays address records associated
              with your customer account. An address record does
              not confirm receipt of cryptocurrency.
            </p>

            <p className="demo-label">
              ADDRESS GENERATION AND REAL-MONEY DEPOSITS DISABLED
            </p>

            {addressLoading && (
              <p>Loading your deposit-address information...</p>
            )}

            {addressError && (
              <p className="market-error">{addressError}</p>
            )}

            {!addressLoading &&
              !addressError &&
              depositAddresses.length === 0 && (
                <div className="empty-state">
                  <div className="empty-icon">◈</div>

                  <h3>No deposit addresses assigned</h3>

                  <p>
                    There are currently no deposit-address records
                    associated with your account.
                  </p>
                </div>
              )}

            {!addressLoading &&
              !addressError &&
              depositAddresses.map((item) => (
                <div className="deposit-record" key={item.id}>
                  <div className="deposit-record-heading">
                    <h3>
                      {item.asset} — {item.network}
                    </h3>

                    <span className="transaction-status">
                      {item.status || "Unknown"}
                    </span>
                  </div>

                  <p className="deposit-label">
                    Deposit address
                  </p>

                  <div className="deposit-address">
                    {item.address || "No address assigned"}
                  </div>

                  <p className="deposit-detail">
                    <strong>Provider:</strong>{" "}
                    {item.provider_name || "Not assigned"}
                  </p>

                  <p className="deposit-detail">
                    <strong>Created:</strong>{" "}
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString()
                      : "Unavailable"}
                  </p>
                </div>
              ))}

            <p className="deposit-notice">
              Address information is read-only. No payment
              verification, wallet generation, or customer
              balance crediting takes place here.
            </p>
          </div>
        </section>

        {/* TRANSACTION HISTORY */}

        <section id="transactions" className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ACCOUNT ACTIVITY</span>
              <h2>Transaction History</h2>
            </div>
          </div>

          <div className="table-card">
            {transactions.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">↔</div>

                <h3>No transaction requests yet</h3>

                <p>Your account activity will appear here.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>TYPE</th>
                      <th>ASSET</th>
                      <th>AMOUNT</th>
                      <th>STATUS</th>
                      <th>DATE</th>
                    </tr>
                  </thead>

                  <tbody>
                    {transactions.map((item) => (
                      <tr key={item.id}>
                        <td>{item.request_type.toUpperCase()}</td>
                        <td>{item.asset}</td>
                        <td>{item.amount}</td>

                        <td>
                          <span className="transaction-status">
                            {item.status}
                          </span>
                        </td>

                        <td>
                          {new Date(
                            item.created_at
                          ).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* ACCOUNT SETTINGS */}

        <section id="account" className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PERSONAL INFORMATION</span>
              <h2>Account Settings</h2>
            </div>
          </div>

          <div className="account-card">
            <div>
              <span>FULL NAME</span>
              <strong>{profile.full_name || "Not provided"}</strong>
            </div>

            <div>
              <span>EMAIL ADDRESS</span>
              <strong>{profile.email || "Not available"}</strong>
            </div>

            <div>
              <span>ACCOUNT TYPE</span>
              <strong>Customer</strong>
            </div>

            <div>
              <span>APPROVAL STATUS</span>
              <strong className="gold-text">Approved</strong>
            </div>
          </div>
        </section>

        <footer>
          <span>© 2026 Funded Crypto Investment</span>
          <span>Demo platform · No real-money transactions</span>
        </footer>
      </main>

      <style jsx>{`
        * {
          box-sizing: border-box;
        }

        .dashboard {
          min-height: 100vh;
          background: #08111f;
          color: #edf2fa;
          font-family: Arial, sans-serif;
        }

        .sidebar {
          position: fixed;
          inset: 0 auto 0 0;
          width: 255px;
          background: #0c192a;
          border-right: 1px solid #1d3047;
          padding: 28px 20px;
          display: flex;
          flex-direction: column;
          z-index: 5;
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 12px;
          color: white;
          text-decoration: none;
          font-size: 12px;
          letter-spacing: 1px;
        }

        .brand strong,
        .brand small {
          display: block;
        }

        .brand small {
          color: #c9a85d;
          margin-top: 5px;
          font-size: 10px;
        }

        .brand-mark {
          width: 42px;
          height: 42px;
          display: grid;
          place-items: center;
          background: linear-gradient(135deg, #e6c778, #a77c2e);
          color: #101827;
          border-radius: 12px;
          font-weight: 900;
          font-size: 16px;
        }

        .nav-label,
        .eyebrow {
          color: #b89a5a;
          font-size: 10px;
          letter-spacing: 1.7px;
          font-weight: bold;
        }

        .nav-label {
          margin: 50px 0 15px 10px;
        }

        nav {
          display: grid;
          gap: 8px;
        }

        .nav-link {
          text-decoration: none;
          color: #9eafc4;
          padding: 14px 12px;
          border-radius: 8px;
          font-size: 13px;
        }

        .nav-link:hover,
        .nav-link.active {
          background: #192b40;
          color: #e4c477;
        }

        .sidebar-bottom {
          margin-top: auto;
        }

        .support-box {
          background: #13243a;
          padding: 16px;
          border-radius: 10px;
          font-size: 12px;
          color: #e5c477;
        }

        .support-box p {
          color: #9aabc0;
          line-height: 1.6;
        }

        .logout {
          width: 100%;
          margin-top: 18px;
          padding: 13px;
          border: 1px solid #35465a;
          border-radius: 8px;
          background: transparent;
          color: #d6deea;
          cursor: pointer;
        }

        .main {
          margin-left: 255px;
          padding: 30px 38px;
          max-width: 1600px;
        }

        .topbar,
        .section-heading,
        .welcome {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
        }

        .topbar {
          margin-bottom: 30px;
        }

        h1 {
          font-size: 27px;
          margin: 8px 0 0;
        }

        h2 {
          font-size: 19px;
          margin: 8px 0;
        }

        .user-info {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .user-info strong,
        .user-info small {
          display: block;
        }

        .user-info strong {
          font-size: 13px;
        }

        .user-info small {
          color: #8fa2b8;
          font-size: 11px;
          margin-top: 5px;
        }

        .avatar {
          width: 40px;
          height: 40px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: #263b54;
          color: #e5c477;
          font-weight: bold;
        }

        .welcome {
          padding: 27px;
          border: 1px solid #304158;
          border-radius: 13px;
          background: linear-gradient(115deg, #14263c, #101c2e);
        }

        .welcome h2 {
          font-size: 22px;
        }

        .welcome p,
        .muted {
          color: #91a2b7;
          font-size: 12px;
        }

        .status,
        .transaction-status {
          color: #6fd5a0;
          background: #143b30;
          border-radius: 30px;
          padding: 8px 13px;
          font-size: 11px;
          white-space: nowrap;
        }

        .stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 17px;
          margin: 22px 0 35px;
        }

        .stat-card,
        .asset-card,
        .table-card,
        .account-card,
        .portfolio-card {
          background: #101e30;
          border: 1px solid #253951;
          border-radius: 12px;
        }

        .stat-card {
          padding: 21px;
        }

        .stat-card span,
        .account-card span {
          color: #91a2b7;
          font-size: 10px;
          letter-spacing: 1px;
        }

        .stat-card h3 {
          font-size: 25px;
          margin: 13px 0 7px;
        }

        .stat-card small {
          color: #8799af;
          font-size: 11px;
        }

        .gold-text {
          color: #e2c273 !important;
        }

        .section {
          margin-bottom: 35px;
          scroll-margin-top: 25px;
        }

        .section-heading {
          margin-bottom: 17px;
        }

        .asset-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 14px;
        }

        .asset-card {
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 18px;
        }

        .coin-icon {
          width: 38px;
          height: 38px;
          flex-shrink: 0;
          border-radius: 50%;
          display: grid;
          place-items: center;
          color: white;
          font-weight: bold;
        }

        .asset-card h3 {
          font-size: 14px;
          margin: 0 0 5px;
        }

        .asset-card span {
          color: #91a2b7;
          font-size: 11px;
        }

        .asset-details {
          min-width: 0;
        }

        .asset-price {
          display: block;
          color: #f0d18a;
          font-size: 16px;
          margin-top: 10px;
        }

        .price-change {
          display: block;
          font-size: 11px;
          margin-top: 6px;
        }

        .positive {
          color: #6fd5a0 !important;
        }

        .negative {
          color: #ff7777 !important;
        }

        .asset-status {
          margin-left: auto;
          color: #e2c273;
          font-size: 10px;
          flex-shrink: 0;
        }

        .market-message,
        .market-updated {
          color: #91a2b7;
          font-size: 11px;
          margin-top: 12px;
        }

        .market-error {
          color: #ff9999;
          font-size: 12px;
          margin: 12px 0;
        }

        .portfolio-card {
          display: flex;
          gap: 17px;
          align-items: flex-start;
          padding: 24px;
        }

        .portfolio-content {
          width: 100%;
          min-width: 0;
        }

        .portfolio-icon,
        .empty-icon {
          display: grid;
          place-items: center;
          width: 43px;
          height: 43px;
          flex-shrink: 0;
          background: #27364a;
          border-radius: 10px;
          color: #e2c273;
          font-size: 22px;
        }

        .portfolio-card h3 {
          margin: 3px 0 9px;
          font-size: 15px;
        }

        .portfolio-card p {
          color: #91a2b7;
          font-size: 12px;
          line-height: 1.7;
        }

        .demo-label {
          display: inline-block;
          color: #e2c273;
          font-size: 9px;
          letter-spacing: 1px;
          margin-top: 7px;
        }

        .balance-row {
          padding: 12px 0;
          border-bottom: 1px solid #26384d;
          display: flex;
          justify-content: space-between;
          gap: 15px;
          font-size: 13px;
        }

        .deposit-card {
          padding: 22px;
        }

        .deposit-description {
          color: #91a2b7;
          font-size: 12px;
          line-height: 1.7;
        }

        .deposit-record {
          border-top: 1px solid #26384d;
          padding: 18px 0;
          overflow-wrap: anywhere;
        }

        .deposit-record-heading {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .deposit-record-heading h3 {
          color: #e2c273;
          font-size: 15px;
        }

        .deposit-label {
          color: #91a2b7;
          font-size: 12px;
          margin-top: 20px;
        }

        .deposit-address {
          background: #08111f;
          border-radius: 8px;
          padding: 13px;
          font-size: 12px;
          line-height: 1.7;
          overflow-wrap: anywhere;
          color: #edf2fa;
        }

        .deposit-detail {
          color: #91a2b7;
          font-size: 11px;
          margin-top: 13px;
        }

        .deposit-notice {
          margin-top: 20px;
          padding: 14px;
          border-radius: 8px;
          background: #172b40;
          color: #e2c273;
          font-size: 11px;
          line-height: 1.7;
        }

        .table-card {
          overflow: hidden;
        }

        .empty-state {
          text-align: center;
          padding: 35px 15px;
        }

        .empty-icon {
          margin: 0 auto 13px;
        }

        .empty-state h3 {
          font-size: 14px;
        }

        .empty-state p {
          color: #91a2b7;
          font-size: 12px;
          line-height: 1.7;
        }

        .table-scroll {
          overflow-x: auto;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          min-width: 570px;
        }

        th,
        td {
          padding: 16px;
          text-align: left;
          border-bottom: 1px solid #26384d;
          font-size: 11px;
        }

        th {
          color: #91a2b7;
          font-size: 9px;
        }

        .transaction-status {
          padding: 5px 9px;
        }

        .account-card {
          padding: 22px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 25px;
        }

        .account-card strong {
          display: block;
          margin-top: 8px;
          font-size: 13px;
        }

        footer {
          border-top: 1px solid #253951;
          padding: 22px 0;
          display: flex;
          justify-content: space-between;
          gap: 15px;
          color: #8193a9;
          font-size: 10px;
        }

        .notice {
          color: #e2c273;
          font-size: 12px;
        }

        .loading {
          min-height: 100vh;
          display: grid;
          place-content: center;
          text-align: center;
          gap: 15px;
          background: #08111f;
          color: #e2c273;
          font-family: Arial, sans-serif;
          padding: 20px;
        }

        .loader {
          width: 30px;
          height: 30px;
          border: 3px solid #35465a;
          border-top-color: #e2c273;
          border-radius: 50%;
          animation: spin 1s linear infinite;
          margin: auto;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        .pending-card {
          max-width: 430px;
          padding: 35px;
          border: 1px solid #35465a;
          border-radius: 14px;
          background: #101e30;
        }

        .pending-card .brand-mark {
          margin: 0 auto 20px;
        }

        .pending-card button {
          padding: 12px 22px;
          background: #d6b467;
          border: 0;
          border-radius: 7px;
          cursor: pointer;
        }

        @media (max-width: 900px) {
          .sidebar {
            width: 205px;
            padding: 22px 14px;
          }

          .main {
            margin-left: 205px;
            padding: 25px 20px;
          }

          .stats {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 650px) {
          .sidebar {
            position: static;
            width: 100%;
            padding: 15px;
          }

          .nav-label {
            margin-top: 20px;
          }

          nav {
            grid-template-columns: repeat(2, 1fr);
          }

          .sidebar-bottom {
            margin-top: 15px;
          }

          .support-box {
            display: none;
          }

          .main {
            margin-left: 0;
            padding: 22px 15px;
          }

          .topbar,
          .welcome,
          .section-heading {
            align-items: flex-start;
          }

          .welcome {
            flex-direction: column;
          }

          .asset-grid,
          .account-card {
            grid-template-columns: 1fr;
          }

          .asset-status {
            font-size: 9px;
          }

          footer {
            flex-direction: column;
          }

          .user-info small {
            display: none;
          }
        }
      `}</style>
    </div>
  );
}
