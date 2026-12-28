
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceKey) {
    throw new Error("Server configuration is incomplete.");
  }

  const authClient = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  const adminClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  return { authClient, adminClient };
}

async function authorizeAdmin(request) {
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
    .select("role, approval_status")
    .eq("id", data.user.id)
    .maybeSingle();

  if (
    profileError ||
    profile?.role !== "admin" ||
    profile?.approval_status !== "approved"
  ) {
    return { error: "Administrator access denied.", status: 403 };
  }

  return { adminClient };
}

export async function GET(request) {
  try {
    const access = await authorizeAdmin(request);

    if (access.error) {
      return Response.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const { data, error } = await access.adminClient
      .from("company_wallet_destinations")
      .select("id, asset, network, wallet_address, status, created_at, updated_at")
      .order("asset", { ascending: true });

    if (error) {
      throw error;
    }

    return Response.json(
      {
        success: true,
        wallets: data || [],
        count: data?.length || 0,
        real_money_enabled: false
      },
      {
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    console.error("Company wallet GET error:", error);

    return Response.json(
      { error: "Unable to load company wallet settings." },
      { status: 500 }
    );
  }
}
