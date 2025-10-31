import { beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_ENV = { ...process.env };

async function loadMetricsStore() {
  const { metricsStore } = await import("../metrics");
  return metricsStore;
}

describe("metricsStore", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
    vi.useRealTimers();
    (globalThis as { __warpdriveMetrics?: unknown }).__warpdriveMetrics = undefined;
    process.env = { ...ORIGINAL_ENV };
  });

  it("records success and failure events with latency", async () => {
    const store = await loadMetricsStore();

    store.record({
      method: "sendTransaction",
      startedAt: 1000,
      completedAt: 1250,
      status: "success",
    });

    store.record({
      method: "sendTransaction",
      startedAt: 2000,
      completedAt: 2600,
      status: "failure",
      error: "RPC error",
    });

    const snapshot = store.snapshot();
    const method = snapshot.methods.sendTransaction;

    expect(method.success).toBe(1);
    expect(method.failure).toBe(1);
    expect(method.total).toBe(2);
    expect(method.averageLatency).toBe(((250 + 600) / 2));
    expect(snapshot.recentEvents).toHaveLength(2);
    expect(snapshot.recentEvents[0].error).toBe("RPC error");
  });

  it("caps the event buffer and computes percentile latencies", async () => {
    const store = await loadMetricsStore();

    for (let i = 0; i < 210; i += 1) {
      store.record({
        method: "buildGatewayTransaction",
        startedAt: 0,
        completedAt: 100 + i,
        status: "success",
      });
    }

    const snapshot = store.snapshot();
    const method = snapshot.methods.buildGatewayTransaction;

    expect(snapshot.recentEvents).toHaveLength(200);
    expect(method.total).toBe(210);
    expect(method.success).toBe(210);
    expect(method.failure).toBe(0);
    expect(method.p95Latency).toBeGreaterThan(0);
    expect(method.averageLatency).toBeGreaterThan(0);
  });
});