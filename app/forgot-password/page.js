"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) throw error;

      setMessage(
        "If an account exists for that email, a password-reset link will be sent. Check your inbox and spam folder."
      );
    } catch {
      setMessage("We could not process the request. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={pageStyle}>
      <section style={cardStyle}>
        <h1 style={headingStyle}>Reset your password</h1>
        <p style={mutedStyle}>
          Enter the email address associated with your account.
        </p>
        <form onSubmit={handleSubmit}>
          <input
            required
            type="email"
            autoComplete="email"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            style={fieldStyle}
          />
          <button disabled={loading} type="submit" style={buttonStyle}>
            {loading ? "Sending..." : "Send reset link"}
          </button>
        </form>
        {message && <p role="status" style={messageStyle}>{message}</p>}
        <p style={{ textAlign: "center", marginTop: "22px" }}>
          <a href="/login" style={linkStyle}>Back to login</a>
        </p>
      </section>
    </main>
  );
}

const pageStyle = {
  minHeight: "100vh",
  background: "#071426",
  color: "#ffffff",
  display: "grid",
  placeItems: "center",
  padding: "24px",
};
const cardStyle = {
  width: "100%",
  maxWidth: "430px",
  boxSizing: "border-box",
  padding: "30px",
  borderRadius: "16px",
  border: "1px solid #263d57",
  background: "#10223a",
};
const headingStyle = { color: "#e8bd65", textAlign: "center" };
const mutedStyle = { color: "#aebdce", textAlign: "center", lineHeight: 1.6 };
const fieldStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "14px",
  marginTop: "12px",
  marginBottom: "14px",
  borderRadius: "8px",
  border: "1px solid #40536b",
  background: "#071426",
  color: "#ffffff",
};
const buttonStyle = {
  width: "100%",
  padding: "14px",
  border: "none",
  borderRadius: "8px",
  background: "#d6ad59",
  color: "#071426",
  fontWeight: "bold",
  cursor: "pointer",
};
const messageStyle = {
  padding: "12px",
  borderRadius: "8px",
  background: "#172f48",
  lineHeight: 1.5,
};
const linkStyle = { color: "#e8bd65", textDecoration: "none" };
