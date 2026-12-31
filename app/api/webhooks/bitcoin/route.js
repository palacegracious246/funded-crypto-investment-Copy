
import { createClient } from "@supabase/supabase-js";
import {
  createHash,
  createPublicKey,
  timingSafeEqual,
  verify,
} from "node:crypto";

export const runtime = "nodejs";

const MAX_BODY_SIZE = 256 * 1024;
const MAX_SIGNATURE_AGE_MS = 5 * 60 * 1000;
const CONFIRMATION_THRESHOLD = 6;

const BLOCKCYPHER_PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEflgGqpIAC9k65JicOPBgXZUExen4rWLq05KwYmZHphTU/fmi3Oe/ckyxo2w3Ayo/SCO/rU2NB90jtCJfz9i1ow==";

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));

  return (
    left.length === right.length &&
    timingSafeEqual(left, right)
  );
}

function getSignatureParameter(header, name) {
  const match = header.match(
    new RegExp(`${name}="([^"]*)"`, "i")
  );
  return match?.[1] ?? null;
}

function verifyBlockCypherSignature(request, rawBody) {
  const signatureHeader = request.headers.get("signature");
  const digestHeader = request.headers.get("digest");
  const dateHeader = request.headers.get("date");

  if (!signatureHeader || !digestHeader || !dateHeader) {
    return false;
  }

  const signature = getSignatureParameter(
    signatureHeader,
    "signature"
  );
  const algorithm = getSignatureParameter(
    signatureHeader,
    "algorithm"
  );
  const signedHeaders = getSignatureParameter(
    signatureHeader,
    "headers"
  );

  if (
    !signature ||
    algorithm?.toLowerCase() !== "ecdsa-sha256" ||
    !signedHeaders
  ) {
    return false;
  }

  const requestDate = Date.parse(dateHeader);

  if (
    !Number.isFinite(requestDate) ||
    Math.abs(Date.now() - requestDate) > MAX_SIGNATURE_AGE_MS
  ) {
    return false;
  }

  const expectedDigest =
    "SHA-256=" +
    createHash("sha256").update(rawBody).digest("base64");

  if (!safeEqual(digestHeader, expectedDigest)) {
    return false;
  }

  const url = new URL(request.url);
  const requestTarget =
    `${request.method.toLowerCase()} ${url.pathname}${url.search}`;

  const signingLines = [];

  for (const headerName of signedHeaders
    .toLowerCase()
    .split(/\s+/)) {
    if (headerName === "(request-target)") {
      signingLines.push(
        `(request-target): ${requestTarget}`
      );
    } else if (headerName === "digest") {
      signingLines.push(`digest: ${digestHeader}`);
    } else if (headerName === "date") {
      signingLines.push(`date: ${dateHeader}`);
    } else {
      const value = request.headers.get(headerName);
      if (value === null) return false;
      signingLines.push(`${headerName}: ${value}`);
    }
  }

  const signingString = signingLines.join("\n");

  try {
    const publicKey = createPublicKey({
      key: Buffer.from(BLOCKCYPHER_PUBLIC_KEY, "base64"),
      format: "der",
      type: "spki",
    });

    return verify(
      "sha256",
      Buffer.from(signingString),
      {
        key: publicKey,
        dsaEncoding: "der",
      },
      Buffer.from(signature, "base64")
    );
  } catch {
    return false;
  }
}

export async function POST(request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY;
    const webhookSecret = process.env.BTC_WEBHOOK_SECRET;
    const companyWallet =
      process.env.BTC_COMPANY_WALLET_ADDRESS;

    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !webhookSecret ||
      !companyWallet
    ) {
      return Response.json(
        { error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const url = new URL(request.url);
    const suppliedSecret = url.searchParams.get("secret");

    if (
      !suppliedSecret ||
      !safeEqual(suppliedSecret, webhookSecret)
    ) {
      return Response.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const rawText = await request.text();

    if (
      Buffer.byteLength(rawText, "utf8") > MAX_BODY_SIZE
    ) {
      return Response.json(
        { error: "Payload too large." },
        { status: 413 }
      );
    }

    const rawBody = Buffer.from(rawText, "utf8");

    if (!verifyBlockCypherSignature(request, rawBody)) {
      return Response.json(
        { error: "Invalid webhook signature." },
        { status: 401 }
      );
    }

    let payload;

    try {
      payload = JSON.parse(rawText);
    } catch {
      return Response.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const txHash = payload.hash;

    if (
      typeof txHash !== "string" ||
      !/^[a-fA-F0-9]{64}$/.test(txHash) ||
      !Array.isArray(payload.outputs)
    ) {
      return Response.json(
        { error: "Invalid Bitcoin transaction payload." },
        { status: 400 }
      );
    }

    const confirmations = Number(payload.confirmations ?? 0);
    const blockHeight = Number(payload.block_height ?? 0);
    const doubleSpend = payload.double_spend === true;

    if (
      !Number.isSafeInteger(confirmations) ||
      confirmations < 0 ||
      !Number.isSafeInteger(blockHeight) ||
      blockHeight < 0
    ) {
      return Response.json(
        { error: "Invalid transaction confirmation data." },
        { status: 400 }
      );
    }

    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const eventType =
      request.headers.get("x-eventtype") ?? "unknown";

    const eventId =
      request.headers.get("x-eventid") ?? null;

    const observations = [];

    for (
      let outputIndex = 0;
      outputIndex < payload.outputs.length;
      outputIndex++
    ) {
      const output = payload.outputs[outputIndex];

      if (!Array.isArray(output.addresses)) continue;

      const matchesCompanyWallet =
        output.addresses.includes(companyWallet);

      const value = Number(output.value);

      if (
        !matchesCompanyWallet ||
        !Number.isSafeInteger(value) ||
        value <= 0
      ) {
        continue;
      }

      let processingStatus = "observed";

      if (doubleSpend) {
        processingStatus = "double_spend_review";
      } else if (
        confirmations >= CONFIRMATION_THRESHOLD
      ) {
        processingStatus = "confirmed_uncredited";
      }

      observations.push({
        tx_hash: txHash.toLowerCase(),
        output_index: outputIndex,
        destination_address: companyWallet,
        value_satoshis: value,
        confirmations,
        block_height: blockHeight,
        event_type: eventType,
        double_spend_detected: doubleSpend,
        processing_status: processingStatus,
        provider_event_id: eventId,
        provider_payload: payload,
      });
    }

    if (observations.length === 0) {
      return Response.json({
        success: true,
        message: "No matching company-wallet outputs.",
        recorded: 0,
        credited: false,
      });
    }

    const { error } = await supabase
      .from("bitcoin_deposit_observations")
      .upsert(observations, {
        onConflict: "tx_hash,output_index",
      });

    if (error) {
      console.error(
        "Bitcoin observation database error:",
        error.message
      );

      return Response.json(
        { error: "Could not record Bitcoin observations." },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      message: "Bitcoin transaction observed successfully.",
      transaction: txHash,
      recorded: observations.length,
      confirmations,
      credited: false,
      funds_moved: false,
    });
  } catch (error) {
    console.error("Bitcoin webhook error:", error);

    return Response.json(
      { error: "Internal server error." },
      { status: 500 }
    );
  }
}
