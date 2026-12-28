
"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function AdminDashboard() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState("");

  async function loadCustomers() {
    setLoading(true);
    setMessage("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const token = sessionData.session?.access_token;

      if (!token) {
        setMessage("Please log in with your administrator account first.");
        return;
      }

      const response = await fetch("/api/admin/customers", {
        headers: {
          Authorization: `Bearer ${token}`
        },
        cache: "no-store"
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Access denied.");
      }

      setCustomers(result.customers || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateCustomer(id, status) {
    setUpdating(id);
    setMessage("");

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) throw new Error("Please log in again.");

      const response = await fetch("/api/admin/customers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          id,
          approval_status: status
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Update failed.");
      }

      setMessage(`Customer successfully ${status}.`);
      await loadCustomers();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setUpdating("");
    }
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  const pending = customers.filter(
    (customer) => customer.approval_status === "pending"
  ).length;

  return (
    <main style={{
      minHeight: "100vh",
      background: "#071426",
      color: "#ffffff",
      padding: "30px 20px"
    }}>
      <div style={{ maxWidth: "1050px", margin: "auto" }}>
        <h1 style={{ color: "#e8bd65" }}>
          Administrator Dashboard
        </h1>

        <p style={{ color: "#aebdce" }}>
          Funded Crypto Investment — Customer Management
        </p>

        <div style={{
          display: "flex",
          gap: "15px",
          flexWrap: "wrap",
          margin: "25px 0"
        }}>
          <div style={cardStyle}>
            <small>Total Customers</small>
            <h2>{customers.length}</h2>
          </div>

          <div style={cardStyle}>
            <small>Pending Approval</small>
            <h2>{pending}</h2>
          </div>

          <div style={cardStyle}>
            <small>Approved</small>
            <h2>
              {customers.filter(
                c => c.approval_status === "approved"
              ).length}
            </h2>
          </div>
        </div>

        <button
          onClick={loadCustomers}
          style={buttonStyle}
        >
          Refresh Customers
        </button>

        {message && (
          <p style={{
            background: "#172f48",
            padding: "14px",
            borderRadius: "8px",
            marginTop: "18px"
          }}>
            {message}
          </p>
        )}

        <h2 style={{ marginTop: "30px" }}>
          Registered Customers
        </h2>

        {loading ? (
          <p>Loading customer records...</p>
        ) : customers.length === 0 ? (
          <p>No customer records available.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: "650px"
            }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#e8bd65" }}>
                  <th style={cellStyle}>Customer</th>
                  <th style={cellStyle}>Email</th>
                  <th style={cellStyle}>Status</th>
                  <th style={cellStyle}>Action</th>
                </tr>
              </thead>

              <tbody>
                {customers.map(customer => (
                  <tr key={customer.id}>
                    <td style={cellStyle}>
                      {customer.full_name || "Not provided"}
                    </td>

                    <td style={cellStyle}>
                      {customer.email || "Not provided"}
                    </td>

                    <td style={cellStyle}>
                      {customer.approval_status}
                    </td>

                    <td style={cellStyle}>
                      {customer.approval_status === "pending" ? (
                        <div style={{
                          display: "flex",
                          gap: "8px"
                        }}>
                          <button
                            disabled={updating === customer.id}
                            onClick={() => updateCustomer(
                              customer.id, "approved"
                            )}
                            style={approveStyle}
                          >
                            Approve
                          </button>

                          <button
                            disabled={updating === customer.id}
                            onClick={() => updateCustomer(
                              customer.id, "rejected"
                            )}
                            style={rejectStyle}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        "No action"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}

const cardStyle = {
  background: "#10223a",
  border: "1px solid #263d57",
  borderRadius: "12px",
  padding: "20px",
  minWidth: "150px",
  flex: "1"
};

const cellStyle = {
  padding: "14px 10px",
  borderBottom: "1px solid #263d57"
};

const buttonStyle = {
  padding: "11px 18px",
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
