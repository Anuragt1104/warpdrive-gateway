import { Buffer } from "buffer";
import {
  Connection,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  BuildGatewayTransactionOptions,
  BuildGatewayTransactionResult,
  SendTransactionOptions,
} from "@/lib/gateway/types";
import { GatewayClient, getGatewayClient } from "@/lib/gateway/client";

export interface GatewayServiceOptions {
  connection: Connection;
  client?: GatewayClient;
}

export interface BuildAndSendOptions {
  buildOptions?: BuildGatewayTransactionOptions;
  sendOptions?: SendTransactionOptions;
}

export interface BuildAndSendResult {
  signature: string;
  transaction: string;
  latestBlockhash: BuildGatewayTransactionResult["latestBlockhash"];
  deliveryMethod?: string;
}

function serializeTransaction(
  transaction: Transaction | VersionedTransaction,
) {
  const serialized = Buffer.from(
    "version" in transaction
      ? transaction.serialize()
      : transaction.serialize({ requireAllSignatures: false }),
  );

  return serialized.toString("base64");
}

export class GatewayService {
  private readonly client: GatewayClient;

  constructor(private readonly options: GatewayServiceOptions) {
    this.client = options.client ?? getGatewayClient();
  }

  async buildGatewayTransaction(
    transaction: Transaction | VersionedTransaction,
    options?: BuildGatewayTransactionOptions,
  ) {
    const serializedTransaction = serializeTransaction(transaction);
    return this.client.buildGatewayTransaction(serializedTransaction, options);
  }

  async sendGatewayTransaction(
    transaction: string,
    options?: SendTransactionOptions,
  ) {
    return this.client.sendTransaction(transaction, options);
  }

  async buildAndSend(
    transaction: Transaction | VersionedTransaction,
    options?: BuildAndSendOptions,
  ): Promise<BuildAndSendResult> {
    const latestBlockhash = await this.options.connection.getLatestBlockhash();

    if (transaction instanceof Transaction) {
      transaction.recentBlockhash = latestBlockhash.blockhash;
    }

    const scopedOptions = options?.buildOptions ?? {};

    const buildResult = await this.buildGatewayTransaction(
      transaction,
      scopedOptions,
    );

    const sendResult = await this.sendGatewayTransaction(
      buildResult.transaction,
      options?.sendOptions,
    );

    return {
      signature: sendResult.result,
      transaction: buildResult.transaction,
      latestBlockhash: buildResult.latestBlockhash,
      deliveryMethod: sendResult.deliveryMethod,
    };
  }
}