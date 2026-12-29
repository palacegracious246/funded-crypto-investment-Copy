
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [mode, setMode] = useState("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
            emailRedirectTo:
              "https://funded-crypto-investment.vercel.app/login"
          }
        });

        if (error) throw error;

        setMessage(
          data.session
            ? "Registration successful. Your account is awaiting approval."
            : "Registration received. Check your email to verify your address."
        );
      } else {
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email,
            password
          });

        if (error) throw error;

        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("role, approval_status, account_frozen")
            .eq("id", data.user.id)
            .single();

        if (profileError) {
          throw new Error(
            "Your account profile could not be verified. Please contact support."
          );
        }

        if (profile.approval_status !== "approved") {
          await supabase.auth.signOut();
          setMessage("Your account is awaiting administrator approval.");
          return;
        }

        if (profile.role === "customer" && profile.account_frozen) {
          await supabase.auth.signOut();
          setMessage("Access to this account is currently restricted. Please contact support.");
          return;
        }

        if (profile.role === "admin") {
          setMessage("Administrator login successful.");
          router.replace("/admin");
        } else if (profile.role === "customer") {
          setMessage("Customer login successful.");
          router.replace("/dashboard");
        } else {
          await supabase.auth.signOut();
          setMessage("Your account role is not authorized.");
        }
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: "#071426",
      color: "#ffffff",
      display: "grid",
      placeItems: "center",
      padding: "24px"
    }}>
      <section style={{
        width: "100%",
        maxWidth: "430px",
        background: "#10223a",
        border: "1px solid #263d57",
        borderRadius: "16px",
        padding: "30px",
        boxSizing: "border-box"
      }}>
        <h1 style={{ color: "#e8bd65", textAlign: "center" }}>
          Funded Crypto Investment
        </h1>

        <h2 style={{ textAlign: "center" }}>
          {mode === "signup" ? "Create Account" : "Welcome Back"}
        </h2>

        <p style={{
          textAlign: "center",
          color: "#aebdce"
        }}>
          Secure account access
        </p>

        <form onSubmit={handleSubmit}>
          {mode === "signup" && (
            <input
              required
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={fieldStyle}
            />
          )}

          <input
            required
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={fieldStyle}
          />

          <input
            required
            type="password"
            minLength={8}
            placeholder="Password (minimum 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={fieldStyle}
          />

          <button
            disabled={loading}
            type="submit"
            style={buttonStyle}
          >
            {loading
              ? "Please wait..."
              : mode === "signup"
                ? "Register"
                : "Login"}
          </button>
        </form>

        {message && (
          <p style={{
            background: "#172f48",
            padding: "12px",
            borderRadius: "8px",
            lineHeight: 1.5
          }}>
            {message}
          </p>
        )}

        {mode === "login" && (
          <p style={{ textAlign: "center", marginTop: "14px" }}>
            <a
              href="/forgot-password"
              style={{ color: "#e8bd65", textDecoration: "none" }}
            >
              Forgot your password?
            </a>
          </p>
        )}

        <p style={{ textAlign: "center", marginTop: "22px" }}>
          {mode === "signup"
            ? "Already have an account?"
            : "New to our platform?"}
          {" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signup" ? "login" : "signup");
              setMessage("");
            }}
            style={{
              background: "none",
              border: "none",
              color: "#e8bd65",
              cursor: "pointer"
            }}
          >
            {mode === "signup" ? "Login" : "Register"}
          </button>
        </p>

        <p style={{
          fontSize: "12px",
          color: "#aebdce",
          textAlign: "center"
        }}>
          New customer accounts require administrator approval.
          This prototype does not accept real deposits.
        </p>
      </section>
    </main>
  );
}

const fieldStyle = {
  width: "100%",
  padding: "14px",
  marginBottom: "14px",
  boxSizing: "border-box",
  borderRadius: "8px",
  border: "1px solid #40536b",
  background: "#071426",
  color: "#ffffff"
};

const buttonStyle = {
  width: "100%",
  padding: "14px",
  border: "none",
  borderRadius: "8px",
  background: "#d6ad59",
  color: "#071426",
  fontWeight: "bold",
  cursor: "pointer"
};
