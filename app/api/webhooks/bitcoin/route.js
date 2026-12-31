
import { createClient } from "@supabase/supabase-js";
import {
  createHash,
  createPublicKey,
  timingSafeEqual,
  verify,
} from "node:crypto";

export const runtime = "nodejs";

const MAX_BODY_SIZE = 256 * 1024;
const CONFIRMATION_THRESHOLD = 6;

const BLOCKCYPHER_PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEflgGqpIAC9k65JicOPBgXZUExen4rWLq05KwYmZHphTU/fmi3Oe/ckyxo2w3Ayo/SCO/rU2NB90jtCJfz9i1ow==";

const publicKey = createPublicKey({
  key: Buffer.from(BLOCKCYPHER_PUBLIC_KEY, "base64"),
  format: "der",
  type: "spki",
});

function safeEqual(a, b) {
  const x = Buffer.from(a || "");
  const y = Buffer.from(b || "");

  return x.length === y.length && timingSafeEqual(x, y);
}

function verifyBlockCypherSignature(request, rawBody) {
  const signatureHeader = request.headers.get("signature");
  const digestHeader = request.headers.get("digest");
  const dateHeader = request.headers.get("date");

  if (!signatureHeader || !digestHeader || !dateHeader) {
    return false;
  }

  const signatureMatch = signatureHeader.match(
    /signature="([^"]+)"/i
  );

  const algorithmMatch = signatureHeader.match(
    /algorithm="([^"]+)"/i
  );

  const headersMatch = signatureHeader.match(
    /headers="([^"]+)"/i
  );

  if (
    !signatureMatch ||
    !algorithmMatch ||
    !headersMatch ||
    algorithmMatch[1].toLowerCase() !== "ecdsa-sha256"
  ) {
    return false;
  }

  const calculatedDigest =
    "SHA-256=" +
    createHash("sha256").update(rawBody).digest("base64");

  if (!safeEqual(calculatedDigest, digestHeader)) {
    return false;
  }

  const signedHeaders = headersMatch[1].toLowerCase().split(/\s+/);
  const requestUrl = new URL(request.url);

  const values = {
    "(request-target)": `post ${requestUrl.pathname}${requestUrl.search}`,
    digest: digestHeader,
    date: dateHeader,
  };

  const signingLines = [];

  for (const header of signedHeaders) {
    if (!Object.prototype.hasOwnProperty.call(values, header)) {
      return false;
    }

    signingLines.push(`${header}: ${values[header]}`);
  }

  const signingString = signingLines.join("\n");

  let signature;

  try {
    signature = Buffer.from(signatureMatch[1], "base64");
  } catch {
    return false;
  }

  if (!signature || signature.length === 0) {
    return false;
  }

  try {
    return verify(
      "sha256",
      Buffer.from(signingString, "utf8"),
      {
        key: publicKey,
        dsaEncoding: "der",
      },
      signature
    );
  } catch {
    return false;
  }
}

export async function POST(request) {
  try {
    const secret = process.env.BTC_WEBHOOK_SECRET;
    const wallet = process.env.BTC_COMPANY_WALLET_ADDRESS;

    if (
      !secret ||
      !wallet ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      return Response.json(
        { error: "Server configuration incomplete" },
        { status: 500 }
      );
    }

    const suppliedSecret =
      new URL(request.url).searchParams.get("secret");

    if (!safeEqual(suppliedSecret, secret)) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > MAX_BODY_SIZE) {
      return Response.json(
        { error: "Payload too large" },
        { status: 413 }
      );
    }

    const rawBody = await request.text();

    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_SIZE) {
      return Response.json(
        { error: "Payload too large" },
        { status: 413 }
      );
    }

    if (!verifyBlockCypherSignature(request, rawBody)) {
      return Response.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    const tx = JSON.parse(rawBody);

    if (
      typeof tx.hash !== "string" ||
      !/^[a-fA-F0-9]{64}$/.test(tx.hash) ||
      !Array.isArray(tx.outputs)
    ) {
      return Response.json(
        { error: "Invalid transaction payload" },
        { status: 400 }
      );
    }

    const confirmations = Number.isInteger(tx.confirmations)
      ? Math.max(0, tx.confirmations)
      : 0;

    const doubleSpend = tx.double_spend === true;

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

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
        block_height:
          Number.isInteger(tx.block_height) &&
          tx.block_height >= 0
            ? tx.block_height
            : null,
        event_type:
          request.headers.get("x-eventtype") || "unknown",
        double_spend_detected: doubleSpend,
        processing_status: doubleSpend
          ? "double_spend_review"
          : confirmations >= CONFIRMATION_THRESHOLD
            ? "confirmed_uncredited"
            : "observed",
        provider_event_id:
          request.headers.get("x-eventid") || null,
        provider_payload: tx,
      });
    }

    if (observations.length === 0) {
      return Response.json({
        success: true,
        recorded: 0,
      });
    }

    const { error } = await supabase
      .from("bitcoin_deposit_observations")
      .upsert(observations, {
        onConflict: "tx_hash,output_index",
      });

    if (error) {
      console.error("Bitcoin observation database error");
      return Response.json(
        { error: "Database write failed" },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      recorded: observations.length,
    });
  } catch {
    return Response.json(
      { error: "Webhook processing failed" },
      { status: 400 }
    );
  }
}
