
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

    if (error) throw error;

    return Response.json(
      { customers: data || [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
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
      id.length > 100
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

    let update = {};
    let auditAction = "";
    let auditReason =
      typeof reason === "string" ? reason.trim().slice(0, 500) : "";

    if (action === "freeze_account") {
      update = { account_frozen: true };
      auditAction = "freeze_account";
    } else if (action === "unfreeze_account") {
      update = { account_frozen: false };
      auditAction = "unfreeze_account";
    } else if (action === "hold_withdrawals") {
      update = { withdrawals_on_hold: true };
      auditAction = "hold_withdrawals";
    } else if (action === "release_withdrawals") {
      update = { withdrawals_on_hold: false };
      auditAction = "release_withdrawals";
    } else if (
      !action &&
      ["approved", "rejected"].includes(approval_status)
    ) {
      update = { approval_status };
      auditAction = `approval_${approval_status}`;

      if (!auditReason) {
        auditReason = "Administrator updated customer approval.";
      }
    } else {
      return Response.json(
        { error: "Invalid administrator action." },
        { status: 400 }
      );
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

    const { data: existing, error: lookupError } =
      await access.adminClient
        .from("profiles")
        .select(
          "id, email, full_name, approval_status, account_frozen, withdrawals_on_hold"
        )
        .eq("id", id)
        .eq("role", "customer")
        .maybeSingle();

    if (lookupError) throw lookupError;

    if (!existing) {
      return Response.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    const oldValue = {};
    const newValue = {};

    for (const key of Object.keys(update)) {
      oldValue[key] = existing[key];
      newValue[key] = update[key];
    }

    const { data: customer, error: updateError } =
      await access.adminClient
        .from("profiles")
        .update(update)
        .eq("id", id)
        .eq("role", "customer")
        .select(
          "id, email, full_name, approval_status, account_frozen, withdrawals_on_hold"
        )
        .maybeSingle();

    if (updateError) throw updateError;

    if (!customer) {
      return Response.json(
        { error: "Customer update could not be completed." },
        { status: 409 }
      );
    }

    const { error: auditError } = await access.adminClient
      .from("admin_audit_logs")
      .insert({
        actor_id: access.adminId,
        target_user_id: id,
        action: auditAction,
        old_value: oldValue,
        new_value: newValue,
        reason: auditReason
      });

    if (auditError) {
      return Response.json(
        {
          error: "Customer was updated, but the audit record could not be saved. Please investigate before continuing.",
          customer
        },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      customer
    });
  } catch {
    return Response.json(
      { error: "Unable to complete administrator action." },
      { status: 500 }
    );
  }
}
