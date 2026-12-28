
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
    ?.replace(/^Bearer\s+/i, "");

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
    .single();

  if (
    error ||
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
      .from("profiles")
      .select("id, email, full_name, approval_status, created_at")
      .eq("role", "customer")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return Response.json(
      { customers: data },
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

    const body = await request.json();
    const { id, approval_status } = body;

    if (
      typeof id !== "string" ||
      !["approved", "rejected"].includes(approval_status)
    ) {
      return Response.json(
        { error: "Invalid customer or approval status." },
        { status: 400 }
      );
    }

    const { data, error } = await access.adminClient
      .from("profiles")
      .update({ approval_status })
      .eq("id", id)
      .eq("role", "customer")
      .select("id, email, full_name, approval_status")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return Response.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    return Response.json({ customer: data });
  } catch {
    return Response.json(
      { error: "Unable to update customer approval." },
      { status: 500 }
    );
  }
}
