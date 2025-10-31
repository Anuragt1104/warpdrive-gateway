import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_ENV = { ...process.env };

async function loadClient() {
  const { GatewayClient } = await import("../client");
  return GatewayClient;
}

async function loadMetrics() {
  const { metricsStore } = await import("../../observability/metrics");
  return metricsStore;
}

describe("GatewayClient", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env = {
      ...ORIGINAL_ENV,
      NODE_ENV: "test",
      GATEWAY_API_KEY: "test-key",
      GATEWAY_BASE_URL: "https://gateway.test",
      SOLANA_CLUSTER: "devnet",
    };
    // Reset metrics singleton
    (globalThis as { __warpdriveMetrics?: unknown }).__warpdriveMetrics = undefined;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("invokes JSON-RPC methods with a successful response", async () => {
    const json = {
      jsonrpc: "2.0",
      id: "rpc-id",
      result: { transaction: "built" },
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(json),
    });

    const GatewayClient = await loadClient();
    const client = new GatewayClient(fetchMock as unknown as typeof fetch);

    const result = await client.buildGatewayTransaction("serialized", {
      skipSimulation: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://gateway.test/v1/devnet?apiKey=test-key");
    expect(options?.method).toBe("POST");

    const parsedBody = JSON.parse(options?.body as string);
    expect(parsedBody.method).toBe("buildGatewayTransaction");
    expect(parsedBody.params[0]).toBe("serialized");
    expect(result).toEqual({ transaction: "built" });

    const metrics = await loadMetrics();
    const snapshot = metrics.snapshot();
    expect(snapshot.methods.buildGatewayTransaction.success).toBe(1);
    expect(snapshot.methods.buildGatewayTransaction.failure).toBe(0);
  });

  it("records HTTP errors and throws", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      statusText: "Bad Gateway",
      text: () => Promise.resolve("upstream failure"),
    });

    const GatewayClient = await loadClient();
    const client = new GatewayClient(fetchMock as unknown as typeof fetch);

    await expect(client.buildGatewayTransaction("serialized")).rejects.toMatchObject({
      status: 502,
    });

    const metrics = await loadMetrics();
    const snapshot = metrics.snapshot();
    expect(snapshot.methods.buildGatewayTransaction.failure).toBe(1);
  });

  it("records RPC errors and throws", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          jsonrpc: "2.0",
          id: "rpc-id",
          error: {
            code: -32000,
            message: "Gateway failure",
          },
        }),
    });

    const GatewayClient = await loadClient();
    const client = new GatewayClient(fetchMock as unknown as typeof fetch);

    await expect(client.buildGatewayTransaction("serialized")).rejects.toMatchObject({
      code: -32000,
      message: "Gateway failure",
    });

    const metrics = await loadMetrics();
    const snapshot = metrics.snapshot();
    expect(snapshot.methods.buildGatewayTransaction.failure).toBe(1);
  });
});