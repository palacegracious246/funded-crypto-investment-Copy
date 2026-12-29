"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("Checking your password-reset link...");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkRecoverySession() {
      const { data, error } = await supabase.auth.getSession();

      if (!active) return;

      if (error || !data.session) {
        setMessage("This password-reset link is invalid or has expired. Request a new link.");
        setReady(false);
        return;
      }

      setMessage("");
      setReady(true);
    }

    checkRecoverySession();

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Your new password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      await supabase.auth.signOut();
      setMessage("Your password has been updated. Redirecting you to login...");
      setTimeout(() => router.replace("/login"), 1800);
    } catch {
      setMessage("We could not update your password. The link may have expired; request a new one.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={pageStyle}>
      <section style={cardStyle}>
        <h1 style={headingStyle}>Choose a new password</h1>
        <p style={mutedStyle}>
          Use at least 8 characters. Do not reuse a password from another website.
        </p>
        {ready ? (
          <form onSubmit={handleSubmit}>
            <input
              required
              type="password"
              minLength={8}
              autoComplete="new-password"
              placeholder="New password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              style={fieldStyle}
            />
            <input
              required
              type="password"
              minLength={8}
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              style={fieldStyle}
            />
            <button disabled={loading} type="submit" style={buttonStyle}>
              {loading ? "Updating..." : "Update password"}
            </button>
          </form>
        ) : (
          <p role="status" style={messageStyle}>{message}</p>
        )}
        {ready && message && <p role="status" style={messageStyle}>{message}</p>}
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
