
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

    const token = authorization.slice(7).trim();

    if (!token) {
      return Response.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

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

    // Verify the customer's login session.
    const { data: authData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !authData.user) {
      return Response.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const user = authData.user;

    // Confirm that the account belongs to an approved customer.
    const { data: profile, error: profileError } =
      await adminClient
        .from("profiles")
        .select("role, approval_status, account_frozen")
        .eq("id", user.id)
        .single();

    if (
      profileError ||
      !profile ||
      profile.role !== "customer" ||
      profile.approval_status !== "approved" ||
      profile.account_frozen
    ) {
      return Response.json(
        { error: "Approved customer access required." },
        { status: 403 }
      );
    }

    // Verify that all restricted operations remain disabled.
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
        {
          error:
            "Accounting access is disabled by platform safety controls.",
        },
        { status: 503 }
      );
    }

    // Read only this customer's server-calculated accounting records.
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

    return Response.json(
      {
        success: true,
        accountType: "demo_accounting",
        realMoneyEnabled: false,
        tradingEnabled: false,
        poolingEnabled: false,
        browserBalanceEditingEnabled: false,
        balances: balances || [],
        notice:
          "Demo accounting records only. These values do not represent real cryptocurrency holdings.",
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Accounting balances API error:", error);

    return Response.json(
      { error: "Unable to load accounting records." },
      { status: 500 }
    );
  }
}
