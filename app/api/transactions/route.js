
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ASSETS = ["BTC", "ETH", "USDT", "USDC"];
const REQUEST_TYPES = ["deposit", "withdrawal"];

function getClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceKey) {
    throw new Error("Server configuration is incomplete.");
  }

  return {
    authClient: createClient(url, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }),
    adminClient: createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })
  };
}

async function authorizeCustomer(request) {
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!token) {
    return { error: "Authentication required.", status: 401 };
  }

  const { authClient, adminClient } = getClients();

  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return { error: "Invalid login session.", status: 401 };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select(
      "id, role, approval_status, account_frozen, withdrawals_on_hold"
    )
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { error: "Customer profile not found.", status: 403 };
  }

  if (
    profile.role !== "customer" ||
    profile.approval_status !== "approved"
  ) {
    return { error: "Your account is not approved.", status: 403 };
  }

  if (profile.account_frozen) {
    return { error: "Your account is frozen. Contact support.", status: 403 };
  }

  return { adminClient, profile };
}

export async function GET(request) {
  try {
    const access = await authorizeCustomer(request);

    if (access.error) {
      return Response.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const { data, error } = await access.adminClient
      .from("transaction_requests")
      .select("id, request_type, asset, amount, status, created_at")
      .eq("user_id", access.profile.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return Response.json(
      { requests: data || [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return Response.json(
      { error: "Unable to load transaction requests." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const access = await authorizeCustomer(request);

    if (access.error) {
      return Response.json(
        { error: access.error },
        { status: access.status }
      );
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const { request_type, asset, amount } = body || {};

    if (!REQUEST_TYPES.includes(request_type)) {
      return Response.json(
        { error: "Invalid transaction request type." },
        { status: 400 }
      );
    }

    if (!ASSETS.includes(asset)) {
      return Response.json(
        { error: "Unsupported cryptocurrency." },
        { status: 400 }
      );
    }

    if (
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1000000000 ||
      !/^\d+(\.\d{1,18})?$/.test(String(amount))
    ) {
      return Response.json(
        { error: "Enter a valid positive amount." },
        { status: 400 }
      );
    }

    if (
      request_type === "withdrawal" &&
      access.profile.withdrawals_on_hold
    ) {
      return Response.json(
        { error: "Withdrawals are currently on hold for your account." },
        { status: 403 }
      );
    }

    return Response.json(
      {
        error:
          "Transaction requests are not yet accepting submissions. The platform is in controlled testing mode."
      },
      { status: 503 }
    );
  } catch {
    return Response.json(
      { error: "Unable to process transaction request." },
      { status: 500 }
    );
  }
}
