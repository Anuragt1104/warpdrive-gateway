import { GatewayJsonRpcMethod, GatewayRequestMeta } from "@/lib/gateway/types";
import { randomId } from "@/lib/utils/random";

type MethodStats = {
  success: number;
  failure: number;
  latencies: number[];
};

export type TransactionEvent = {
  id: string;
  method: GatewayJsonRpcMethod;
  status: "success" | "failure";
  timestamp: number;
  latency: number;
  error?: string;
};

export type MethodSnapshot = {
  success: number;
  failure: number;
  total: number;
  averageLatency: number;
  p95Latency: number;
};

export type MetricsSnapshot = {
  methods: Record<GatewayJsonRpcMethod, MethodSnapshot>;
  recentEvents: TransactionEvent[];
};

class MetricsStore {
  private readonly methodStats: Record<GatewayJsonRpcMethod, MethodStats> =
    {
      buildGatewayTransaction: { success: 0, failure: 0, latencies: [] },
      sendTransaction: { success: 0, failure: 0, latencies: [] },
      getTipInstructions: { success: 0, failure: 0, latencies: [] },
    };

  private readonly events: TransactionEvent[] = [];

  record(meta: GatewayRequestMeta) {
    if (!meta.completedAt) {
      meta.completedAt = Date.now();
    }

    const latency = meta.completedAt - meta.startedAt;
    const stats = this.methodStats[meta.method];

    if (meta.status === "success") {
      stats.success += 1;
    } else {
      stats.failure += 1;
    }

    stats.latencies.push(latency);
    if (stats.latencies.length > 200) {
      stats.latencies.shift();
    }

    this.events.unshift({
      id: randomId("event"),
      method: meta.method,
      status: meta.status,
      timestamp: meta.completedAt,
      latency,
      error: meta.error,
    });

    if (this.events.length > 200) {
      this.events.pop();
    }
  }

  snapshot(): MetricsSnapshot {
    const methodEntries = Object.entries(this.methodStats).map(
      ([method, stats]) => {
        const total = stats.success + stats.failure;
        const latencies = [...stats.latencies].sort((a, b) => a - b);

        const averageLatency =
          latencies.length === 0
            ? 0
            : latencies.reduce((acc, item) => acc + item, 0) /
              latencies.length;

        const index = Math.min(
          latencies.length - 1,
          Math.floor(latencies.length * 0.95),
        );

        const p95Latency = latencies.length === 0 ? 0 : latencies[index];

        const snapshot: MethodSnapshot = {
          success: stats.success,
          failure: stats.failure,
          total,
          averageLatency,
          p95Latency,
        };

        return [method as GatewayJsonRpcMethod, snapshot] as const;
      },
    );

    return {
      methods: Object.fromEntries(methodEntries) as Record<
        GatewayJsonRpcMethod,
        MethodSnapshot
      >,
      recentEvents: [...this.events],
    } satisfies MetricsSnapshot;
  }
}

declare global {
  var __warpdriveMetrics: MetricsStore | undefined;
}

export const metricsStore = globalThis.__warpdriveMetrics ??= new MetricsStore();