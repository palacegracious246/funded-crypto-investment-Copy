
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getClients(token = null) {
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

  const reviewClient = token
    ? createClient(url, anonKey, {
        global: {
          headers: {
            Authorization: `Bearer ${token}`
          }
        },
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      })
    : null;

  return { authClient, adminClient, reviewClient };
}

async function authorizeAdmin(request) {
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!token) {
    return { error: "Authentication required.", status: 401 };
  }

  const { authClient, adminClient, reviewClient } = getClients(token);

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

  return {
    adminClient,
    reviewClient,
    adminId: data.user.id
  };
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

    const { data: requests, error } = await access.adminClient
      .from("transaction_requests")
      .select(
        "id, user_id, request_type, asset, amount, status, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      throw error;
    }

    const userIds = [
      ...new Set((requests || []).map((item) => item.user_id))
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

    const results = (requests || []).map((item) => ({
      ...item,
      customer: customerMap.get(item.user_id) || null
    }));

    return Response.json(
      {
        requests: results,
        count: results.length,
        limit: 100,
        review_enabled: true
      },
      {
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    console.error("Transaction request GET error:", error);

    return Response.json(
      { error: "Unable to load transaction requests." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const access = await authorizeAdmin(request);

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

    const requestId = body?.request_id;
    const newStatus = body?.status;
    const reason =
      typeof body?.reason === "string" ? body.reason.trim() : "";

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      typeof requestId !== "string" ||
      !uuidPattern.test(requestId)
    ) {
      return Response.json(
        { error: "A valid transaction request ID is required." },
        { status: 400 }
      );
    }

    if (!["approved", "rejected"].includes(newStatus)) {
      return Response.json(
        { error: "Choose approved or rejected." },
        { status: 400 }
      );
    }

    if (!reason || reason.length > 1000) {
      return Response.json(
        { error: "A reason of 1–1000 characters is required." },
        { status: 400 }
      );
    }

    const { data, error } = await access.reviewClient.rpc(
      "review_transaction_request",
      {
        p_request_id: requestId,
        p_new_status: newStatus,
        p_reason: reason
      }
    );

    if (error) {
      console.error("Transaction request review error:", error);

      const message = error.message || "";

      if (
        message.includes("already been reviewed") ||
        message.includes("not found")
      ) {
        return Response.json(
          { error: message },
          { status: 409 }
        );
      }

      if (
        message.includes("Administrator access required") ||
        message.includes("Authentication required")
      ) {
        return Response.json(
          { error: "Administrator authorization failed." },
          { status: 403 }
        );
      }

      return Response.json(
        { error: "Unable to review this transaction request." },
        { status: 400 }
      );
    }

    return Response.json(
      {
        success: true,
        message: `Request ${newStatus}. No cryptocurrency was transferred and no customer balance was changed.`,
        result: data
      },
      {
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    console.error("Transaction request POST error:", error);

    return Response.json(
      { error: "Unable to process the review request." },
      { status: 500 }
    );
  }
}
