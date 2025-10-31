export class GatewayHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly bodyText: string,
  ) {
    super(`Gateway HTTP error ${status}: ${statusText}`);
  }
}

export class GatewayRpcError extends Error {
  constructor(
    public readonly code: number,
    public readonly message: string,
    public readonly data?: unknown,
  ) {
    super(`Gateway RPC error ${code}: ${message}`);
  }
}