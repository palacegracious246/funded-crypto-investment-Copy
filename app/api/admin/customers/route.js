
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getClients(token) {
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

  const userClient = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  });

  return { authClient, adminClient, userClient };
}

async function authorizeAdmin(request) {
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!token) {
    return { error: "Authentication required.", status: 401 };
  }

  const { authClient, adminClient, userClient } =
    getClients(token);

  const { data: authData, error: authError } =
    await authClient.auth.getUser(token);

  if (authError || !authData.user) {
    return { error: "Invalid login session.", status: 401 };
  }

  const { data: profile, error } = await adminClient
    .from("profiles")
    .select("role, approval_status")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (
    error ||
    profile?.role !== "admin" ||
    profile?.approval_status !== "approved"
  ) {
    return { error: "Administrator access denied.", status: 403 };
  }

  return {
    adminClient,
    userClient,
    adminId: authData.user.id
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

    const { data, error } = await access.adminClient
      .from("profiles")
      .select(
        "id, email, full_name, approval_status, account_frozen, withdrawals_on_hold, created_at"
      )
      .eq("role", "customer")
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return Response.json(
      { customers: data || [] },
      {
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    console.error("Admin customers GET error:", error);

    return Response.json(
      { error: "Unable to load customers." },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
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

    const { id, approval_status, action, reason } = body || {};

    if (
      typeof id !== "string" ||
      !UUID_PATTERN.test(id)
    ) {
      return Response.json(
        { error: "Invalid customer ID." },
        { status: 400 }
      );
    }

    const allowedActions = [
      "freeze_account",
      "unfreeze_account",
      "hold_withdrawals",
      "release_withdrawals"
    ];

    let auditAction = "";

    if (allowedActions.includes(action)) {
      auditAction = action;
    } else if (
      !action &&
      approval_status === "approved"
    ) {
      auditAction = "approval_approved";
    } else if (
      !action &&
      approval_status === "rejected"
    ) {
      auditAction = "approval_rejected";
    } else {
      return Response.json(
        { error: "Invalid administrator action." },
        { status: 400 }
      );
    }

    let auditReason = "";

    if (reason !== undefined && reason !== null) {
      if (
        typeof reason !== "string" ||
        reason.length > 500
      ) {
        return Response.json(
          { error: "Reason must be 500 characters or fewer." },
          { status: 400 }
        );
      }

      auditReason = reason.trim();
    }

    if (
      allowedActions.includes(action) &&
      !auditReason
    ) {
      return Response.json(
        { error: "Please provide a reason for this account action." },
        { status: 400 }
      );
    }

    if (
      !auditReason &&
      auditAction.startsWith("approval_")
    ) {
      auditReason =
        "Administrator updated customer approval.";
    }

    // Execute the protected database function using
    // the authenticated administrator's own session.
    const { data, error } = await access.userClient.rpc(
      "admin_update_customer_and_audit",
      {
        p_target_user_id: id,
        p_action: auditAction,
        p_reason: auditReason
      }
    );

    if (error) {
      console.error("Customer update RPC error:", error);

      const message = error.message || "";

      if (message.includes("Administrator access denied")) {
        return Response.json(
          { error: "Administrator access denied." },
          { status: 403 }
        );
      }

      if (message.includes("Customer not found")) {
        return Response.json(
          { error: "Customer not found." },
          { status: 404 }
        );
      }

      if (
        message.includes("Invalid administrator action") ||
        message.includes("reason is required")
      ) {
        return Response.json(
          { error: "Invalid action or missing reason." },
          { status: 400 }
        );
      }

      return Response.json(
        {
          error:
            "Customer update and audit operation failed. No partial update should have been saved."
        },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      message: "Customer updated and audit record saved.",
      customer: data?.customer || null
    });
  } catch (error) {
    console.error("Admin customers PATCH error:", error);

    return Response.json(
      { error: "Unable to complete administrator action." },
      { status: 500 }
    );
  }
}
