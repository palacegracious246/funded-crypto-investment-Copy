
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";

const CONFIRMATION_THRESHOLD = 6;
const MAX_BODY_SIZE = 256 * 1024;

function secretMatches(received, expected) {
  if (!received || !expected) return false;

  const a = Buffer.from(received);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request) {
  try {
    const secret = process.env.BTC_WEBHOOK_SECRET;
    const wallet = process.env.BTC_COMPANY_WALLET_ADDRESS;
    const receivedSecret = new URL(request.url).searchParams.get("secret");

    if (!secret || !wallet || !process.env.NEXT_PUBLIC_SUPABASE_URL ||
        !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return Response.json(
        { error: "Server configuration is incomplete" },
        { status: 500 }
      );
    }

    if (!secretMatches(receivedSecret, secret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentLength = Number(request.headers.get("content-length") || 0);

    if (contentLength > MAX_BODY_SIZE) {
      return Response.json({ error: "Payload too large" }, { status: 413 });
    }

    const rawBody = await request.text();

    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_SIZE) {
      return Response.json({ error: "Payload too large" }, { status: 413 });
    }

    const tx = JSON.parse(rawBody);

    if (
      typeof tx.hash !== "string" ||
      !/^[a-fA-F0-9]{64}$/.test(tx.hash) ||
      !Array.isArray(tx.outputs)
    ) {
      return Response.json({ error: "Invalid transaction payload" }, { status: 400 });
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    const eventType = request.headers.get("X-EventType") || "unknown";
    const providerEventId = request.headers.get("X-EventId") || null;
    const confirmations = Number.isInteger(tx.confirmations)
      ? Math.max(0, tx.confirmations)
      : 0;

    const doubleSpend = tx.double_spend === true;
    const blockHeight =
      Number.isInteger(tx.block_height) && tx.block_height >= 0
        ? tx.block_height
        : null;

    const observations = [];

    for (let index = 0; index < tx.outputs.length; index++) {
      const output = tx.outputs[index];

      if (
        !Array.isArray(output.addresses) ||
        !output.addresses.includes(wallet)
      ) {
        continue;
      }

      if (
        !Number.isSafeInteger(output.value) ||
        output.value <= 0
      ) {
        continue;
      }

      observations.push({
        tx_hash: tx.hash.toLowerCase(),
        output_index: index,
        destination_address: wallet,
        value_satoshis: output.value,
        confirmations,
        block_height: blockHeight,
        event_type: eventType,
        double_spend_detected: doubleSpend,
        processing_status: doubleSpend
          ? "double_spend_review"
          : confirmations >= CONFIRMATION_THRESHOLD
            ? "confirmed_uncredited"
            : "observed",
        provider_event_id: providerEventId,
        provider_payload: tx
      });
    }

    if (observations.length === 0) {
      return Response.json({
        success: true,
        recorded: 0,
        message: "No matching payment outputs"
      });
    }

    const { error } = await supabase
      .from("bitcoin_deposit_observations")
      .upsert(observations, {
        onConflict: "tx_hash,output_index"
      });

    if (error) {
      console.error("Bitcoin observation database error:", error.message);
      return Response.json(
        { error: "Could not save transaction observation" },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      recorded: observations.length
    });
  } catch (error) {
    console.error("Bitcoin webhook error:", error.message);

    return Response.json(
      { error: "Invalid request or server error" },
      { status: 400 }
    );
  }
}
