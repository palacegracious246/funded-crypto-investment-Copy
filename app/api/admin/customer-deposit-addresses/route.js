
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

    const { data: addresses, error } = await access.adminClient
      .from("customer_deposit_addresses")
      .select(
        "id, user_id, asset, network, address, provider_name, provider_reference, status, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      throw error;
    }

    const userIds = [
      ...new Set((addresses || []).map((item) => item.user_id))
    ];

    let customers = [];

    if (userIds.length > 0) {
      const { data, error: customerError } = await access.adminClient
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds)
        .eq("role", "customer");

      if (customerError) {
        throw customerError;
      }

      customers = data || [];
    }

    const customerMap = new Map(
      customers.map((customer) => [customer.id, customer])
    );

    const results = (addresses || []).map((item) => ({
      ...item,
      customer: customerMap.get(item.user_id) || null
    }));

    return Response.json(
      {
        success: true,
        addresses: results,
        count: results.length,
        limit: 200,
        real_money_enabled: false
      },
      {
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    console.error("Customer deposit addresses GET error:", error);

    return Response.json(
      { error: "Unable to load customer deposit addresses." },
      { status: 500 }
    );
  }
}
