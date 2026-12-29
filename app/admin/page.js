
"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function AdminDashboard() {
  const [customers, setCustomers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [companyWallets, setCompanyWallets] = useState([]);
  const [depositAddresses, setDepositAddresses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [addressesLoading, setAddressesLoading] = useState(false);

  const [message, setMessage] = useState("");
  const [requestError, setRequestError] = useState("");
  const [walletError, setWalletError] = useState("");
  const [addressError, setAddressError] = useState("");

  const [updating, setUpdating] = useState("");
  const [reasons, setReasons] = useState({});
  const [requestReasons, setRequestReasons] = useState({});

  async function getToken() {
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    const token = data.session?.access_token;

    if (!token) {
      throw new Error("Please log in with your administrator account.");
    }

    return token;
  }

  async function loadCustomers() {
    setLoading(true);
    setMessage("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/customers", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load customers.");
      }

      setCustomers(result.customers || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadTransactionRequests() {
    setRequestsLoading(true);
    setRequestError("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/transaction-requests", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load transaction requests."
        );
      }

      setRequests(result.requests || []);
    } catch (error) {
      setRequestError(error.message);
    } finally {
      setRequestsLoading(false);
    }
  }

  async function loadCompanyWallets() {
    setWalletsLoading(true);
    setWalletError("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/company-wallets", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load company wallets."
        );
      }

      setCompanyWallets(result.wallets || []);
    } catch (error) {
      setWalletError(error.message);
    } finally {
      setWalletsLoading(false);
    }
  }

  async function loadCustomerDepositAddresses() {
    setAddressesLoading(true);
    setAddressError("");

    try {
      const token = await getToken();

      const response = await fetch(
        "/api/admin/customer-deposit-addresses",
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store"
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load customer deposit addresses."
        );
      }

      setDepositAddresses(result.addresses || []);
    } catch (error) {
      setAddressError(error.message);
    } finally {
      setAddressesLoading(false);
    }
  }

  async function refreshDashboard() {
    await Promise.all([
      loadCustomers(),
      loadTransactionRequests()
    ]);
  }

  async function performAction(customer, payload, successMessage) {
    const key = `${customer.id}-${payload.action || payload.approval_status}`;

    setUpdating(key);
    setMessage("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/customers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          id: customer.id,
          ...payload
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Administrator action failed.");
      }

      setMessage(successMessage);

      setReasons((previous) => ({
        ...previous,
        [customer.id]: ""
      }));

      await loadCustomers();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setUpdating("");
    }
  }

  function manageCustomer(customer, action, successMessage) {
    const reason = (reasons[customer.id] || "").trim();

    if (!reason) {
      setMessage("Enter a reason before changing a customer account.");
      return;
    }

    if (!window.confirm(
      `Confirm this action for ${customer.full_name || customer.email || "this customer"}?`
    )) {
      return;
    }

    performAction(customer, { action, reason }, successMessage);
  }

  function updateApproval(customer, status) {
    const reason =
      (reasons[customer.id] || "").trim() ||
      `Administrator changed approval status to ${status}.`;

    if (!window.confirm(`Confirm ${status} for this customer?`)) {
      return;
    }

    performAction(
      customer,
      { approval_status: status, reason },
      `Customer ${status} successfully.`
    );
  }

  async function reviewTransactionRequest(request, status) {
    const reason = (requestReasons[request.id] || "").trim();

    if (!reason) {
      setRequestError("Enter a reason before reviewing this request.");
      return;
    }

    if (reason.length > 1000) {
      setRequestError("The review reason cannot exceed 1000 characters.");
      return;
    }

    const customerName =
      request.customer?.full_name ||
      request.customer?.email ||
      "this customer";

    const confirmed = window.confirm(
      `Confirm ${status} for this ${request.request_type} request from ${customerName}?\n\nThis only changes the request record. No cryptocurrency will be transferred and no customer balance will change.`
    );

    if (!confirmed) return;

    setUpdating(request.id);
    setRequestError("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/transaction-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          request_id: request.id,
          status,
          reason
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to review this request."
        );
      }

      setRequestReasons((previous) => ({
        ...previous,
        [request.id]: ""
      }));

      setRequestError("");
      setMessage(result.message || `Request ${status}.`);

      await loadTransactionRequests();
    } catch (error) {
      setRequestError(error.message);
    } finally {
      setUpdating("");
    }
  }

  useEffect(() => {
    refreshDashboard();
  }, []);

  const pending = customers.filter(
    (customer) => customer.approval_status === "pending"
  ).length;

  const approved = customers.filter(
    (customer) => customer.approval_status === "approved"
  ).length;

  const frozen = customers.filter(
    (customer) => customer.account_frozen
  ).length;

  const withdrawalHolds = customers.filter(
    (customer) => customer.withdrawals_on_hold
  ).length;

  const depositRequests = requests.filter(
    (request) => request.request_type === "deposit"
  ).length;

  const withdrawalRequests = requests.filter(
    (request) => request.request_type === "withdrawal"
  ).length;

  const pendingRequests = requests.filter(
    (request) => request.status?.toLowerCase() === "pending"
  ).length;

  return (
    <main style={pageStyle}>
      <div style={containerStyle}>
        <h1 style={{ color: "#e8bd65" }}>
          Administrator Dashboard
        </h1>

        <p style={mutedStyle}>
          Funded Crypto Investment — Customer Management
        </p>

        <div style={statsStyle}>
          <StatCard label="Total Customers" value={customers.length} />
          <StatCard label="Pending Approval" value={pending} />
          <StatCard label="Approved" value={approved} />
          <StatCard label="Frozen Accounts" value={frozen} />
          <StatCard label="Withdrawal Holds" value={withdrawalHolds} />
        </div>

        <button
          onClick={refreshDashboard}
          disabled={loading || requestsLoading}
          style={buttonStyle}
        >
          {loading || requestsLoading
            ? "Refreshing..."
            : "Refresh Dashboard"}
        </button>

        {message && (
          <p style={messageStyle}>{message}</p>
        )}

        {/* COMPANY WALLET SETTINGS */}

        <section style={transactionSectionStyle}>
          <h2 style={{ color: "#e8bd65" }}>
            Company Wallet Settings
          </h2>

          <p style={mutedStyle}>
            Configured company receiving destinations.
          </p>

          <p style={{ color: "#e8bd65", fontWeight: "bold" }}>
            REAL-MONEY TRANSFERS DISABLED
          </p>

          <button
            onClick={loadCompanyWallets}
            disabled={walletsLoading}
            style={buttonStyle}
          >
            {walletsLoading
              ? "Loading Wallets..."
              : "Load Company Wallets"}
          </button>

          {walletError && (
            <p style={errorMessageStyle}>{walletError}</p>
          )}

          {!walletsLoading && companyWallets.length > 0 && (
            <div style={walletGridStyle}>
              {companyWallets.map((wallet) => (
                <article key={wallet.id} style={requestCardStyle}>
                  <h3 style={{ color: "#e8bd65" }}>
                    {wallet.asset} — {wallet.network}
                  </h3>

                  <p style={mutedStyle}>
                    Company receiving address
                  </p>

                  <p style={walletAddressStyle}>
                    {wallet.wallet_address}
                  </p>

                  <p>
                    <strong>Status:</strong>{" "}
                    <span style={{ color: "#e8bd65" }}>
                      {wallet.status}
                    </span>
                  </p>
                </article>
              ))}
            </div>
          )}

          {!walletsLoading &&
            !walletError &&
            companyWallets.length === 0 && (
              <p style={mutedStyle}>
                Click Load Company Wallets to retrieve the records.
              </p>
            )}
        </section>

        {/* CUSTOMER DEPOSIT ADDRESSES */}

        <section style={transactionSectionStyle}>
          <h2 style={{ color: "#e8bd65" }}>
            Customer Deposit Addresses
          </h2>

          <p style={mutedStyle}>
            Read-only records associated with individual customer accounts.
          </p>

          <p style={{ color: "#e8bd65", fontWeight: "bold" }}>
            ADDRESS GENERATION AND REAL-MONEY DEPOSITS DISABLED
          </p>

          <button
            onClick={loadCustomerDepositAddresses}
            disabled={addressesLoading}
            style={buttonStyle}
          >
            {addressesLoading
              ? "Loading Customer Addresses..."
              : "Load Customer Deposit Addresses"}
          </button>

          {addressError && (
            <p style={errorMessageStyle}>{addressError}</p>
          )}

          {!addressesLoading &&
            !addressError &&
            depositAddresses.length === 0 && (
              <p style={mutedStyle}>
                No customer deposit-address records are currently available.
                This does not mean a customer has made a deposit.
              </p>
            )}

          {!addressesLoading && depositAddresses.length > 0 && (
            <>
              <p style={mutedStyle}>
                Records loaded: {depositAddresses.length}
              </p>

              <div style={{ display: "grid", gap: "16px", marginTop: "20px" }}>
                {depositAddresses.map((item) => (
                  <article key={item.id} style={requestCardStyle}>
                    <h3 style={{ color: "#e8bd65" }}>
                      {item.customer?.full_name || "Customer"}
                    </h3>

                    <p style={mutedStyle}>
                      {item.customer?.email || "Email unavailable"}
                    </p>

                    <p>
                      <strong>Asset:</strong> {item.asset}
                    </p>

                    <p>
                      <strong>Network:</strong> {item.network}
                    </p>

                    <p>
                      <strong>Address status:</strong>{" "}
                      <span style={statusStyle}>
                        {item.status || "Unknown"}
                      </span>
                    </p>

                    <p>
                      <strong>Deposit address:</strong>
                    </p>

                    <p style={walletAddressStyle}>
                      {item.address || "No address assigned"}
                    </p>

                    <p>
                      <strong>Provider:</strong>{" "}
                      {item.provider_name || "Not assigned"}
                    </p>

                    <p>
                      <strong>Provider reference:</strong>{" "}
                      {item.provider_reference || "Not available"}
                    </p>

                    <p>
                      <strong>Created:</strong>{" "}
                      {item.created_at
                        ? new Date(item.created_at).toLocaleString()
                        : "Date unavailable"}
                    </p>

                    <p style={requestIdStyle}>
                      <strong>Customer record ID:</strong> {item.user_id}
                    </p>

                    <p style={requestIdStyle}>
                      <strong>Address record ID:</strong> {item.id}
                    </p>
                  </article>
                ))}
              </div>
            </>
          )}

          <p style={noticeStyle}>
            These are address metadata records only. They do not verify
            blockchain payments, create wallets, or credit customer balances.
          </p>
        </section>

        {/* REGISTERED CUSTOMERS */}

        <h2 style={{ marginTop: "35px" }}>
          Registered Customers
        </h2>

        {loading ? (
          <p>Loading customer records...</p>
        ) : customers.length === 0 ? (
          <p>No customer records available.</p>
        ) : (
          <div style={{ display: "grid", gap: "20px" }}>
            {customers.map((customer) => {
              const isFrozen = Boolean(customer.account_frozen);
              const held = Boolean(customer.withdrawals_on_hold);

              // Match the complete customer ID and separator.
              const busy = updating.startsWith(`${customer.id}-`);

              return (
                <section key={customer.id} style={customerCardStyle}>
                  <h3 style={{ color: "#e8bd65" }}>
                    {customer.full_name || "Customer"}
                  </h3>

                  <p style={mutedStyle}>
                    {customer.email || "Email not provided"}
                  </p>

                  <p>
                    <strong>Approval:</strong>{" "}
                    {customer.approval_status}
                  </p>

                  <p>
                    <strong>Account:</strong>{" "}
                    <span style={{
                      color: isFrozen ? "#ff7777" : "#65d69a"
                    }}>
                      {isFrozen ? "FROZEN" : "ACTIVE"}
                    </span>
                  </p>

                  <p>
                    <strong>Withdrawals:</strong>{" "}
                    <span style={{
                      color: held ? "#ff7777" : "#65d69a"
                    }}>
                      {held ? "ON HOLD" : "NOT ON HOLD"}
                    </span>
                  </p>

                  <label style={labelStyle}>
                    Reason for administrative action
                  </label>

                  <textarea
                    value={reasons[customer.id] || ""}
                    onChange={(event) =>
                      setReasons((previous) => ({
                        ...previous,
                        [customer.id]: event.target.value
                      }))
                    }
                    placeholder="Enter the reason for your action..."
                    rows={2}
                    style={textareaStyle}
                  />

                  <div style={actionsStyle}>
                    {customer.approval_status === "pending" && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => updateApproval(customer, "approved")}
                          style={approveStyle}
                        >
                          Approve
                        </button>

                        <button
                          disabled={busy}
                          onClick={() => updateApproval(customer, "rejected")}
                          style={rejectStyle}
                        >
                          Reject
                        </button>
                      </>
                    )}

                    <button
                      disabled={busy}
                      onClick={() =>
                        manageCustomer(
                          customer,
                          isFrozen ? "unfreeze_account" : "freeze_account",
                          isFrozen
                            ? "Customer account unfrozen."
                            : "Customer account frozen."
                        )
                      }
                      style={isFrozen ? approveStyle : rejectStyle}
                    >
                      {isFrozen ? "Unfreeze Account" : "Freeze Account"}
                    </button>

                    <button
                      disabled={busy}
                      onClick={() =>
                        manageCustomer(
                          customer,
                          held ? "release_withdrawals" : "hold_withdrawals",
                          held
                            ? "Withdrawal hold released."
                            : "Withdrawals placed on hold."
                        )
                      }
                      style={held ? approveStyle : buttonStyle}
                    >
                      {held ? "Release Withdrawals" : "Hold Withdrawals"}
                    </button>
                  </div>

                  {busy && (
                    <p style={mutedStyle}>Updating customer...</p>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {/* TRANSACTION REQUESTS */}

        <section style={transactionSectionStyle}>
          <h2 style={{ color: "#e8bd65" }}>
            Transaction Requests
          </h2>

          <p style={mutedStyle}>
            Review customer deposit and withdrawal requests.
          </p>

          <div style={statsStyle}>
            <StatCard label="Requests Loaded" value={requests.length} />
            <StatCard label="Deposit Requests" value={depositRequests} />
            <StatCard label="Withdrawal Requests" value={withdrawalRequests} />
            <StatCard label="Pending Requests" value={pendingRequests} />
          </div>

          <button
            onClick={loadTransactionRequests}
            disabled={requestsLoading}
            style={buttonStyle}
          >
            {requestsLoading ? "Loading..." : "Refresh Requests"}
          </button>

          {requestError && (
            <p style={errorMessageStyle}>{requestError}</p>
          )}

          {requestsLoading ? (
            <p>Loading transaction requests...</p>
          ) : requests.length === 0 ? (
            <p style={mutedStyle}>
              No transaction requests are currently available.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "16px", marginTop: "20px" }}>
              {requests.map((request) => {
                const customer = request.customer;
                const isDeposit = request.request_type === "deposit";
                const isPending =
                  request.status?.toLowerCase() === "pending";
                const busy = updating === request.id;

                return (
                  <article key={request.id} style={requestCardStyle}>
                    <div style={requestHeaderStyle}>
                      <h3 style={{ color: "#e8bd65", margin: 0 }}>
                        {isDeposit ? "Deposit Request" : "Withdrawal Request"}
                      </h3>

                      <span style={statusStyle}>
                        {request.status || "Unknown"}
                      </span>
                    </div>

                    <p>
                      <strong>Customer:</strong>{" "}
                      {customer?.full_name || "Customer"}
                    </p>

                    <p style={mutedStyle}>
                      {customer?.email || "Email unavailable"}
                    </p>

                    <p>
                      <strong>Asset:</strong> {request.asset}
                    </p>

                    <p>
                      <strong>Requested amount:</strong>{" "}
                      {String(request.amount)} {request.asset}
                    </p>

                    <p><strong>Request ID:</strong></p>

                    <p style={requestIdStyle}>{request.id}</p>

                    <p>
                      <strong>Submitted:</strong>{" "}
                      {request.created_at
                        ? new Date(request.created_at).toLocaleString()
                        : "Date unavailable"}
                    </p>

                    {isPending && (
                      <>
                        <label style={labelStyle}>
                          Mandatory review reason
                        </label>

                        <textarea
                          value={requestReasons[request.id] || ""}
                          onChange={(event) =>
                            setRequestReasons((previous) => ({
                              ...previous,
                              [request.id]: event.target.value
                            }))
                          }
                          placeholder="Explain why this request is being approved or rejected..."
                          rows={3}
                          maxLength={1000}
                          style={textareaStyle}
                        />

                        <div style={actionsStyle}>
                          <button
                            disabled={busy || updating !== ""}
                            onClick={() =>
                              reviewTransactionRequest(request, "approved")
                            }
                            style={approveStyle}
                          >
                            {busy ? "Processing..." : "Approve Request"}
                          </button>

                          <button
                            disabled={busy || updating !== ""}
                            onClick={() =>
                              reviewTransactionRequest(request, "rejected")
                            }
                            style={rejectStyle}
                          >
                            {busy ? "Processing..." : "Reject Request"}
                          </button>
                        </div>
                      </>
                    )}

                    {!isPending && (
                      <p style={mutedStyle}>
                        This request has already been reviewed. No further
                        decision is available.
                      </p>
                    )}

                    <p style={mutedStyle}>
                      This is a request record, not proof of a completed
                      blockchain transaction.
                    </p>
                  </article>
                );
              })}
            </div>
          )}

          <p style={noticeStyle}>
            Request review only. No customer funds are credited, debited,
            or transferred from this dashboard.
          </p>
        </section>
      </div>
    </main>
  );
}

function StatCard({ label, value }) {
  return (
    <div style={statCardStyle}>
      <small style={mutedStyle}>{label}</small>
      <h2>{value}</h2>
    </div>
  );
}

const pageStyle = {
  minHeight: "100vh",
  background: "#071426",
  color: "#ffffff",
  padding: "30px 20px"
};

const containerStyle = {
  maxWidth: "1050px",
  margin: "auto"
};

const statsStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
  gap: "14px",
  margin: "25px 0"
};

const statCardStyle = {
  background: "#10223a",
  border: "1px solid #263d57",
  borderRadius: "12px",
  padding: "18px"
};

const customerCardStyle = {
  background: "#10223a",
  border: "1px solid #263d57",
  borderRadius: "12px",
  padding: "20px"
};

const transactionSectionStyle = {
  marginTop: "45px",
  paddingTop: "25px",
  borderTop: "1px solid #263d57"
};

const requestCardStyle = {
  background: "#10223a",
  border: "1px solid #263d57",
  borderRadius: "12px",
  padding: "20px",
  overflowWrap: "anywhere"
};

const walletGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
  gap: "14px",
  marginTop: "20px"
};

const walletAddressStyle = {
  color: "#d8e4f0",
  overflowWrap: "anywhere",
  fontSize: "13px",
  lineHeight: "1.7",
  background: "#071426",
  padding: "12px",
  borderRadius: "7px"
};

const requestHeaderStyle = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "12px",
  marginBottom: "15px"
};

const statusStyle = {
  background: "#263d57",
  color: "#e8bd65",
  padding: "7px 12px",
  borderRadius: "20px",
  fontSize: "13px",
  textTransform: "uppercase"
};

const requestIdStyle = {
  color: "#aebdce",
  fontSize: "12px",
  overflowWrap: "anywhere"
};

const noticeStyle = {
  marginTop: "25px",
  padding: "14px",
  background: "#172f48",
  borderRadius: "8px",
  color: "#e8bd65"
};

const mutedStyle = {
  color: "#aebdce"
};

const labelStyle = {
  display: "block",
  marginTop: "18px",
  marginBottom: "8px",
  color: "#e8bd65"
};

const textareaStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px",
  borderRadius: "7px",
  border: "1px solid #40536b",
  background: "#071426",
  color: "#ffffff",
  resize: "vertical"
};

const actionsStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: "10px",
  marginTop: "15px"
};

const buttonStyle = {
  padding: "11px 16px",
  borderRadius: "7px",
  border: "none",
  background: "#d6ad59",
  color: "#071426",
  fontWeight: "bold",
  cursor: "pointer"
};

const approveStyle = {
  ...buttonStyle,
  background: "#247d58",
  color: "#ffffff"
};

const rejectStyle = {
  ...buttonStyle,
  background: "#a43c46",
  color: "#ffffff"
};

const messageStyle = {
  background: "#172f48",
  padding: "14px",
  borderRadius: "8px",
  marginTop: "18px"
};

const errorMessageStyle = {
  background: "#49232b",
  color: "#ffb4b4",
  padding: "14px",
  borderRadius: "8px",
  marginTop: "18px"
};
