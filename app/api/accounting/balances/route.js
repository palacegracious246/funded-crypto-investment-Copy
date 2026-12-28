
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return Response.json(
        { error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return Response.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const token = authorization.slice(7);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Verify the customer's access token.
    const { data: authData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !authData.user) {
      return Response.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const user = authData.user;

    // Confirm that the account is an approved customer.
    const { data: profile, error: profileError } =
      await adminClient
        .from("profiles")
        .select("role, approval_status")
        .eq("id", user.id)
        .single();

    if (profileError || !profile) {
      return Response.json(
        { error: "Customer profile not found." },
        { status: 403 }
      );
    }

    if (
      profile.role !== "customer" ||
      profile.approval_status !== "approved"
    ) {
      return Response.json(
        { error: "Approved customer access required." },
        { status: 403 }
      );
    }

    // Confirm that all restricted operations remain disabled.
    const { data: controls, error: controlsError } =
      await adminClient
        .from("platform_controls")
        .select(
          "pooling_enabled, trading_enabled, browser_balance_editing_enabled, real_money_enabled"
        )
        .eq("id", true)
        .single();

    if (controlsError || !controls) {
      return Response.json(
        { error: "Platform safety controls could not be verified." },
        { status: 503 }
      );
    }

    if (
      controls.pooling_enabled ||
      controls.trading_enabled ||
      controls.browser_balance_editing_enabled ||
      controls.real_money_enabled
    ) {
      return Response.json(
        { error: "Accounting access is disabled by platform safety controls." },
        { status: 503 }
      );
    }

    // Read only this customer's server-calculated accounting balances.
    const { data: balances, error: balanceError } =
      await adminClient
        .from("ledger_account_balances")
        .select("asset, calculated_balance")
        .eq("customer_id", user.id);

    if (balanceError) {
      return Response.json(
        { error: "Unable to retrieve accounting records." },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      accountType: "real_accounting",
      realMoneyEnabled: true,
      tradingEnabled: true,
      poolingEnabled: true,
      browserBalanceEditingEnabled: true,
      balances: balances || [],
    });
  } catch {
    return Response.json(
      { approved },
    );
  }
}
