export type GatewayEncoding = "base64" | "base58";

export type PriorityRange = "low" | "medium" | "high" | "max";

export type DeliveryMethodType =
  | "rpc"
  | "jito"
  | "sanctum-sender"
  | "helius-sender";

export type JsonRpcId = string | number;

export type JsonRpcVersion = "2.0";

export type GatewayJsonRpcMethod =
  | "getTipInstructions"
  | "buildGatewayTransaction"
  | "sendTransaction";

export interface JsonRpcRequest {
  jsonrpc: JsonRpcVersion;
  id: JsonRpcId;
  method: GatewayJsonRpcMethod;
  params?: unknown[];
}

export interface JsonRpcSuccess<T> {
  jsonrpc: JsonRpcVersion;
  id: JsonRpcId;
  result: T;
}

export interface JsonRpcError {
  jsonrpc: JsonRpcVersion;
  id: JsonRpcId;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export type JsonRpcResponse<T> = JsonRpcSuccess<T> | JsonRpcError;

export interface GatewayTipInstruction {
  programId: string;
  accounts: Array<{
    pubkey: string;
    isSigner: boolean;
    isWritable: boolean;
  }>;
  data: number[];
}

export interface GetTipInstructionsOptions {
  feePayer: string;
  jitoTipRange?: PriorityRange;
  deliveryMethodType?: DeliveryMethodType;
}

export interface BuildGatewayTransactionOptions {
  encoding?: GatewayEncoding;
  skipSimulation?: boolean;
  skipPriorityFee?: boolean;
  cuPriceRange?: Exclude<PriorityRange, "max">;
  jitoTipRange?: PriorityRange;
  expireInSlots?: number;
  deliveryMethodType?: DeliveryMethodType;
}

export interface BuildGatewayTransactionResult {
  transaction: string;
  latestBlockhash: {
    blockhash: string;
    lastValidBlockHeight: string;
  };
}

export interface SendTransactionOptions {
  encoding?: GatewayEncoding;
  startSlot?: number;
}

export interface SendTransactionResult {
  result: string;
  deliveryMethod?: string;
}

export interface GatewayRequestMeta {
  startedAt: number;
  completedAt?: number;
  method: GatewayJsonRpcMethod;
  status: "success" | "failure";
  error?: string;
}