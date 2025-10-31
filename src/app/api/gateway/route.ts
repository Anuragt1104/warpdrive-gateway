import { Buffer } from "buffer";
import { NextRequest, NextResponse } from "next/server";
import {
  Connection,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  assertGatewayCredentials,
  getRpcEndpoint,
  serverEnv,
} from "@/config/env";
import { GatewayService } from "@/lib/gateway/service";
import { metricsStore } from "@/lib/observability/metrics";

type GatewayAction =
  | { action: "build"; transaction: string; options?: unknown }
  | { action: "send"; transaction: string; options?: unknown }
  | { action: "buildAndSend"; transaction: string; options?: unknown }
  | { action: "metrics" };

function createService() {
  assertGatewayCredentials();

  const connection = new Connection(getRpcEndpoint(), {
    commitment: "confirmed",
  });

  return new GatewayService({ connection });
}

function decodeTransaction(serialized: string) {
  const buffer = Buffer.from(serialized, "base64");
  try {
    return VersionedTransaction.deserialize(buffer);
  } catch (error) {
    console.warn("Failed to deserialize as VersionedTransaction, trying legacy", error);
    return Transaction.from(buffer);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as GatewayAction;

    if (!body?.action) {
      return NextResponse.json({ error: "Missing action" }, { status: 400 });
    }

    if (body.action === "metrics") {
      return NextResponse.json({
        environment: serverEnv.SOLANA_CLUSTER,
        metrics: metricsStore.snapshot(),
      });
    }

    if (!body.transaction) {
      return NextResponse.json(
        { error: "Missing transaction payload" },
        { status: 400 },
      );
    }

    const service = createService();

    switch (body.action) {
      case "build": {
        const transaction = decodeTransaction(body.transaction);
        const result = await service.buildGatewayTransaction(
          transaction,
          body.options as never,
        );

        return NextResponse.json({
          transaction: result.transaction,
          latestBlockhash: result.latestBlockhash,
        });
      }
      case "send": {
        const result = await service.sendGatewayTransaction(
          body.transaction,
          body.options as never,
        );

        return NextResponse.json(result);
      }
      case "buildAndSend": {
        const transaction = decodeTransaction(body.transaction);
        const result = await service.buildAndSend(transaction, body.options as never);

        return NextResponse.json(result);
      }
      default:
        return NextResponse.json(
          { error: `Unknown action ${(body as GatewayAction).action}` },
          { status: 400 },
        );
    }
  } catch (error) {
    console.error("Gateway API error", error);
    return NextResponse.json(
      { error: "Gateway API request failed" },
      { status: 500 },
    );
  }
}