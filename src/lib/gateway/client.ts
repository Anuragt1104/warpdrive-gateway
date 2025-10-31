import {
  BuildGatewayTransactionOptions,
  BuildGatewayTransactionResult,
  GatewayJsonRpcMethod,
  GatewayTipInstruction,
  GatewayRequestMeta,
  JsonRpcRequest,
  JsonRpcResponse,
  SendTransactionOptions,
  SendTransactionResult,
  GetTipInstructionsOptions,
} from "@/lib/gateway/types";
import { buildGatewayUrl } from "@/config/env";
import { GatewayHttpError, GatewayRpcError } from "@/lib/gateway/errors";
import { metricsStore } from "@/lib/observability/metrics";
import { randomId } from "@/lib/utils/random";

export class GatewayClient {
  private readonly gatewayUrl: string;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {
    this.gatewayUrl = buildGatewayUrl("v1");
  }

  private async request<T>(
    method: GatewayJsonRpcMethod,
    params: unknown[],
  ): Promise<T> {
    const startedAt = Date.now();
    const requestBody: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: randomId("rpc"),
      method,
      params,
    };

    const response = await this.fetchImpl(this.gatewayUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const bodyText = await response.text();
      const meta: GatewayRequestMeta = {
        startedAt,
        completedAt: Date.now(),
        method,
        status: "failure",
        error: `${response.status} ${response.statusText}`,
      };
      metricsStore.record(meta);

      throw new GatewayHttpError(response.status, response.statusText, bodyText);
    }

    const json = (await response.json()) as JsonRpcResponse<T>;

    if ("error" in json) {
      const meta: GatewayRequestMeta = {
        startedAt,
        completedAt: Date.now(),
        method,
        status: "failure",
        error: `${json.error.code}: ${json.error.message}`,
      };
      metricsStore.record(meta);

      throw new GatewayRpcError(json.error.code, json.error.message, json.error.data);
    }

    const meta: GatewayRequestMeta = {
      startedAt,
      completedAt: Date.now(),
      method,
      status: "success",
    };
    metricsStore.record(meta);

    return json.result;
  }

  async getTipInstructions(
    options: GetTipInstructionsOptions,
  ): Promise<GatewayTipInstruction[]> {
    return this.request<GatewayTipInstruction[]>("getTipInstructions", [
      options,
    ]);
  }

  async buildGatewayTransaction(
    transaction: string,
    options?: BuildGatewayTransactionOptions,
  ): Promise<BuildGatewayTransactionResult> {
    return this.request<BuildGatewayTransactionResult>(
      "buildGatewayTransaction",
      [transaction, options ?? {}],
    );
  }

  async sendTransaction(
    transaction: string,
    options?: SendTransactionOptions,
  ): Promise<SendTransactionResult> {
    return this.request<SendTransactionResult>("sendTransaction", [
      transaction,
      options ?? { encoding: "base64" },
    ]);
  }
}

let client: GatewayClient | null = null;

export function getGatewayClient() {
  if (!client) {
    client = new GatewayClient();
  }

  return client;
}