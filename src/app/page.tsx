"use client";

import { useMemo, useState } from "react";
import type {
  ComponentType,
  ReactNode,
  InputHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import useSWR from "swr";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Activity,
  ArrowRight,
  Loader2,
  Rocket,
  Send,
  ShieldCheck,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import clsx from "clsx";
import { publicEnv } from "@/config/public-env";
import type {
  MetricsSnapshot,
  MethodSnapshot,
} from "@/lib/observability/metrics";
import type { GatewayJsonRpcMethod } from "@/lib/gateway/types";

const buildFormSchema = z.object({
  transaction: z
    .string()
    .min(1, "Provide a base64 serialized transaction"),
  cuPriceRange: z.enum(["low", "medium", "high"]).optional(),
  jitoTipRange: z.enum(["low", "medium", "high", "max"]).optional(),
  skipSimulation: z.boolean().default(false),
  skipPriorityFee: z.boolean().default(false),
});

const sendFormSchema = z.object({
  transaction: z.string().min(1, "Transaction payload is required"),
  encoding: z.enum(["base64", "base58"]).default("base64"),
  startSlot: z
    .preprocess(
      (value) => (value === "" || value === undefined ? undefined : value),
      z.coerce.number().optional(),
    )
    .refine((val) => val === undefined || Number.isFinite(val), {
      message: "Start slot must be a number",
    }),
});

type BuildFormInput = z.input<typeof buildFormSchema>;
type BuildFormValues = z.output<typeof buildFormSchema>;
type SendFormInput = z.input<typeof sendFormSchema>;
type SendFormValues = z.output<typeof sendFormSchema>;

type GatewayMetricsResponse = {
  environment: string;
  metrics: MetricsSnapshot;
};

async function gatewayRequest<T>(body: unknown) {
  const response = await fetch("/api/gateway", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Gateway request failed");
  }

  return (await response.json()) as T;
}

function formatLatency(ms: number) {
  if (!ms) return "0ms";
  if (ms < 1) return `${ms.toFixed(2)}ms`;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function SectionCard({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-neutral-200/50 bg-white/70 shadow-sm backdrop-blur dark:border-white/10 dark:bg-neutral-900/60">
      <div className="flex items-center gap-3 border-b border-neutral-200/60 px-6 py-4 dark:border-white/10">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
            {title}
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {description}
          </p>
        </div>
      </div>
      <div className="px-6 py-6 sm:px-8">{children}</div>
    </div>
  );
}

function FormLabel({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className="text-sm font-medium text-neutral-700 dark:text-neutral-300"
    >
      {children}
    </label>
  );
}

function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100",
        className,
      )}
      {...props}
    />
  );
}

function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={clsx(
        "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100",
        className,
      )}
      {...props}
    />
  );
}

function Toggle({
  label,
  checked,
  onChange,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={clsx(
        "flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition",
        checked
          ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/10 dark:text-indigo-300"
          : "border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300",
      )}
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {description ? (
          <span className="block text-xs text-neutral-500 dark:text-neutral-400">
            {description}
          </span>
        ) : null}
      </span>
      <span
        className={clsx(
          "flex h-5 w-10 items-center rounded-full border transition",
          checked ? "border-indigo-500 bg-indigo-500" : "border-neutral-300 bg-neutral-200",
        )}
      >
        <span
          className={clsx(
            "h-4 w-4 rounded-full bg-white shadow transition",
            checked ? "translate-x-5" : "translate-x-1",
          )}
        />
      </span>
    </button>
  );
}

export default function Home() {
  const [buildResult, setBuildResult] = useState<{
    transaction: string;
    latestBlockhash: { blockhash: string; lastValidBlockHeight: string };
  } | null>(null);
  const [sendResult, setSendResult] = useState<{
    result: string;
    deliveryMethod?: string;
  } | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [isBuilding, setIsBuilding] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const buildForm = useForm<BuildFormInput, undefined, BuildFormValues>({
    resolver: zodResolver(buildFormSchema),
    mode: "onChange",
    defaultValues: {
      transaction: "",
      cuPriceRange: "medium",
      jitoTipRange: "medium",
      skipSimulation: false,
      skipPriorityFee: false,
    },
  });

  const sendForm = useForm<SendFormInput, undefined, SendFormValues>({
    resolver: zodResolver(sendFormSchema),
    mode: "onChange",
    defaultValues: {
      transaction: "",
      encoding: "base64",
      startSlot: undefined,
    },
  });

  const { data: metricsData, error: metricsError } = useSWR<GatewayMetricsResponse>(
    "gateway-metrics",
    () => gatewayRequest<GatewayMetricsResponse>({ action: "metrics" }),
    {
      refreshInterval: 4000,
    },
  );

  const latestEvents = metricsData?.metrics.recentEvents.slice(0, 5) ?? [];
  const skipSimulation = buildForm.watch("skipSimulation") ?? false;
  const skipPriorityFee = buildForm.watch("skipPriorityFee") ?? false;

  const appendLog = (entry: string) => {
    setLogs((current) => [entry, ...current].slice(0, 20));
  };

  const handleBuild = buildForm.handleSubmit(async (values) => {
    try {
      setIsBuilding(true);
      setBuildError(null);
      appendLog(`Building transaction with priority ${values.cuPriceRange ?? "-"}`);

      const result = await gatewayRequest<{
        transaction: string;
        latestBlockhash: { blockhash: string; lastValidBlockHeight: string };
      }>({
        action: "build",
        transaction: values.transaction,
        options: {
          skipSimulation: values.skipSimulation,
          skipPriorityFee: values.skipPriorityFee,
          cuPriceRange: values.cuPriceRange,
          jitoTipRange: values.jitoTipRange,
        },
      });

      setBuildResult(result);
      setSendResult(null);
      sendForm.reset({
        transaction: result.transaction,
        encoding: "base64",
        startSlot: undefined,
      });
      appendLog("Gateway build successful. Ready to send.");
    } catch (error) {
      console.error(error);
      setBuildError(error instanceof Error ? error.message : String(error));
      appendLog("Failed to build transaction");
    } finally {
      setIsBuilding(false);
    }
  });

  const handleSend = sendForm.handleSubmit(async (values) => {
    try {
      setIsSending(true);
      setSendError(null);
      appendLog("Dispatching transaction via Sanctum Gateway");

      const result = await gatewayRequest<{
        result: string;
        deliveryMethod?: string;
      }>({
        action: "send",
        transaction: values.transaction,
        options: {
          encoding: values.encoding,
          startSlot: values.startSlot,
        },
      });

      setSendResult(result);
      appendLog(`Gateway send submitted signature ${result.result}`);
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : String(error));
      appendLog("Failed to send transaction");
    } finally {
      setIsSending(false);
    }
  });

  const handleBuildAndSend = async () => {
    const values = buildForm.getValues();
    try {
      await buildForm.trigger();
      if (!buildForm.formState.isValid) {
        setBuildError("Fix validation errors before submitting");
        return;
      }

      setIsBuilding(true);
      setIsSending(true);
      setBuildError(null);
      setSendError(null);
      appendLog("Executing build & send pipeline");

      const result = await gatewayRequest<{
        signature: string;
        transaction: string;
        latestBlockhash: { blockhash: string; lastValidBlockHeight: string };
        deliveryMethod?: string;
      }>({
        action: "buildAndSend",
        transaction: values.transaction,
        options: {
          buildOptions: {
            skipSimulation: values.skipSimulation,
            skipPriorityFee: values.skipPriorityFee,
            cuPriceRange: values.cuPriceRange,
            jitoTipRange: values.jitoTipRange,
          },
        },
      });

      setBuildResult({
        transaction: result.transaction,
        latestBlockhash: result.latestBlockhash,
      });
      setSendResult({
        result: result.signature,
        deliveryMethod: result.deliveryMethod,
      });
      sendForm.reset({
        transaction: result.transaction,
        encoding: "base64",
      });
      appendLog(`Pipeline complete. Signature ${result.signature}`);
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : String(error));
      appendLog("Build & send pipeline failed");
    } finally {
      setIsBuilding(false);
      setIsSending(false);
    }
  };

  const metricsSummary = useMemo(() => {
    const entries = Object.entries(
      metricsData?.metrics.methods ?? {},
    ) as Array<[GatewayJsonRpcMethod, MethodSnapshot]>;

    return entries.map(([method, stats]) => (
      <tr key={method} className="border-t border-neutral-200/60 dark:border-neutral-800">
        <td className="py-2 text-sm font-medium capitalize text-neutral-700 dark:text-neutral-200">
          {method}
        </td>
        <td className="py-2 text-sm text-emerald-600 dark:text-emerald-400">
          {stats.success}
        </td>
        <td className="py-2 text-sm text-rose-500 dark:text-rose-400">
          {stats.failure}
        </td>
        <td className="py-2 text-sm text-neutral-600 dark:text-neutral-400">
          {stats.total}
        </td>
        <td className="py-2 text-sm text-neutral-600 dark:text-neutral-400">
          {formatLatency(stats.averageLatency)}
        </td>
        <td className="py-2 text-sm text-neutral-600 dark:text-neutral-400">
          {formatLatency(stats.p95Latency)}
        </td>
      </tr>
    ));
  }, [metricsData]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-neutral-50 via-white to-neutral-100 px-6 py-12 dark:from-neutral-950 dark:via-neutral-900 dark:to-neutral-950">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10">
        <header className="flex flex-col gap-4 rounded-3xl border border-neutral-200/50 bg-white/80 px-8 py-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-neutral-900/70">
          <div className="flex items-center gap-3 text-sm text-indigo-600 dark:text-indigo-400">
            <ShieldCheck className="h-5 w-5" /> Sanctum Gateway Reliability Suite
          </div>
          <h1 className="text-3xl font-bold text-neutral-900 dark:text-white sm:text-4xl">
            WarpDrive Gateway Control Center
          </h1>
          <p className="max-w-3xl text-base text-neutral-600 dark:text-neutral-400">
            Deploy fast, observable transactions across the Solana network. Configure priority fees, construct adaptive delivery strategies, and capture live telemetry—all without leaving this dashboard.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-500 dark:text-neutral-400">
            <span className="rounded-full border border-neutral-200 px-3 py-1 dark:border-neutral-700">
              Cluster: {publicEnv.solanaCluster}
            </span>
            <span className="rounded-full border border-neutral-200 px-3 py-1 dark:border-neutral-700">
              Gateway base: {publicEnv.gatewayBaseUrl}
            </span>
          </div>
        </header>

        <main className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="flex flex-col gap-8">
            <SectionCard
              title="Build priority-aware transaction"
              description="Tune compute budget, tip ranges, and simulation behaviour before relaying to Sanctum Gateway."
              icon={Rocket}
            >
              <form onSubmit={handleBuild} className="space-y-6">
                <div className="space-y-2">
                  <FormLabel htmlFor="build-transaction">Serialized transaction (base64)</FormLabel>
                  <TextArea
                    id="build-transaction"
                    rows={5}
                    placeholder="Paste base64 transaction"
                    {...buildForm.register("transaction")}
                  />
                  {buildForm.formState.errors.transaction ? (
                    <p className="text-sm text-rose-500">
                      {buildForm.formState.errors.transaction.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <FormLabel htmlFor="cuPriceRange">Compute unit price</FormLabel>
                    <select
                      id="cuPriceRange"
                      className="mt-2 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                      {...buildForm.register("cuPriceRange")}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <div>
                    <FormLabel htmlFor="jitoTipRange">Tip strategy</FormLabel>
                    <select
                      id="jitoTipRange"
                      className="mt-2 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                      {...buildForm.register("jitoTipRange")}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="max">Max</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Toggle
                    label="Skip simulation"
                    description="Useful for production-ready transactions"
                    checked={skipSimulation}
                    onChange={(checked) => buildForm.setValue("skipSimulation", checked)}
                  />
                  <Toggle
                    label="Skip priority fee"
                    description="Disable automatic fee optimization"
                    checked={skipPriorityFee}
                    onChange={(checked) => buildForm.setValue("skipPriorityFee", checked)}
                  />
                </div>

                {buildError ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                    {buildError}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:cursor-not-allowed disabled:bg-indigo-400"
                    disabled={isBuilding}
                  >
                    {isBuilding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                    Build transaction
                  </button>
                  <button
                    type="button"
                    onClick={handleBuildAndSend}
                    className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-600 transition hover:border-indigo-300 hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300"
                    disabled={isBuilding || isSending}
                  >
                    {(isBuilding || isSending) ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                    Build & send pipeline
                  </button>
                </div>

                {buildResult ? (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <div className="font-semibold">Gateway build result</div>
                    <div className="grid gap-2">
                      <div>
                        <span className="font-medium">Blockhash:</span> {buildResult.latestBlockhash.blockhash}
                      </div>
                      <div>
                        <span className="font-medium">Valid until:</span> height {buildResult.latestBlockhash.lastValidBlockHeight}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 px-3 py-2 font-mono text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200">
                      {buildResult.transaction.slice(0, 120)}…
                    </div>
                  </div>
                ) : null}
              </form>
            </SectionCard>

            <SectionCard
              title="Dispatch via Gateway"
              description="Submit a signed transaction to Sanctum with adaptive delivery strategies."
              icon={Send}
            >
              <form onSubmit={handleSend} className="space-y-6">
                <div className="space-y-2">
                  <FormLabel htmlFor="send-transaction">Serialized transaction</FormLabel>
                  <TextArea
                    id="send-transaction"
                    rows={4}
                    placeholder="Gateway-built transaction payload"
                    {...sendForm.register("transaction")}
                  />
                  {sendForm.formState.errors.transaction ? (
                    <p className="text-sm text-rose-500">
                      {sendForm.formState.errors.transaction.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <FormLabel htmlFor="encoding">Encoding</FormLabel>
                    <select
                      id="encoding"
                      className="mt-2 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                      {...sendForm.register("encoding")}
                    >
                      <option value="base64">base64</option>
                      <option value="base58">base58</option>
                    </select>
                  </div>
                  <div>
                    <FormLabel htmlFor="startSlot">Start slot (optional)</FormLabel>
                    <Input
                      id="startSlot"
                      placeholder="e.g. 255000000"
                      inputMode="numeric"
                      {...sendForm.register("startSlot")}
                    />
                    {sendForm.formState.errors.startSlot ? (
                      <p className="pt-1 text-sm text-rose-500">
                        {sendForm.formState.errors.startSlot.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                {sendError ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                    {sendError}
                  </div>
                ) : null}

                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300 disabled:cursor-not-allowed disabled:bg-emerald-400"
                  disabled={isSending}
                >
                  {isSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send transaction
                </button>

                {sendResult ? (
                  <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-4 text-sm text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
                    <div>
                      <span className="font-medium">Signature:</span> {sendResult.result}
                    </div>
                    {sendResult.deliveryMethod ? (
                      <div>
                        <span className="font-medium">Delivery method:</span> {sendResult.deliveryMethod}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </form>
            </SectionCard>
          </div>

          <div className="flex flex-col gap-8">
            <SectionCard
              title="Live Gateway telemetry"
              description="Track method-level success rates, latency trends, and recent delivery events."
              icon={Activity}
            >
              <div className="space-y-4">
                <div className="overflow-hidden rounded-xl border border-neutral-200/80 dark:border-neutral-700">
                  <table className="min-w-full divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
                    <thead className="bg-neutral-100/70 text-neutral-600 dark:bg-neutral-800/50 dark:text-neutral-400">
                      <tr>
                        <th className="py-2 text-left font-medium">Method</th>
                        <th className="py-2 text-left font-medium">Success</th>
                        <th className="py-2 text-left font-medium">Failures</th>
                        <th className="py-2 text-left font-medium">Total</th>
                        <th className="py-2 text-left font-medium">Avg latency</th>
                        <th className="py-2 text-left font-medium">p95 latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800">
                      {metricsSummary && metricsSummary.length > 0 ? (
                        metricsSummary
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-sm text-neutral-500 dark:text-neutral-400">
                            {metricsError ? "Failed to load metrics" : "Waiting for gateway activity"}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl border border-neutral-200/70 bg-neutral-50/80 px-4 py-4 dark:border-neutral-800 dark:bg-neutral-900/60">
                  <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">
                    Recent events
                  </h3>
                  <ul className="mt-3 space-y-3 text-sm">
                    {latestEvents.length > 0 ? (
                      latestEvents.map((event) => (
                        <li
                          key={event.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-neutral-200/60 bg-white px-3 py-3 dark:border-neutral-800 dark:bg-neutral-900"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium capitalize text-neutral-800 dark:text-neutral-200">
                                {event.method}
                              </span>
                              <span
                                className={clsx(
                                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                                  event.status === "success"
                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                                    : "bg-rose-100 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
                                )}
                              >
                                {event.status}
                              </span>
                            </div>
                            <div className="text-xs text-neutral-500 dark:text-neutral-400">
                              Latency {formatLatency(event.latency)}
                            </div>
                            {event.error ? (
                              <div className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                {event.error}
                              </div>
                            ) : null}
                          </div>
                          <div className="text-xs text-neutral-400">
                            {formatDistanceToNow(event.timestamp, { addSuffix: true })}
                          </div>
                        </li>
                      ))
                    ) : (
                      <li className="text-sm text-neutral-500 dark:text-neutral-400">
                        No events recorded yet.
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Execution log"
              description="Inspect the sequence of operations executed from this dashboard."
              icon={Activity}
            >
              <div className="max-h-72 overflow-y-auto rounded-xl border border-neutral-200 bg-neutral-50/80 px-4 py-3 font-mono text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/70 dark:text-neutral-400">
                <ul className="space-y-2">
                  {logs.length > 0 ? (
                    logs.map((log, index) => (
                      <li key={`${log}-${index}`}>
                        <span className="text-indigo-500">›</span> {log}
                      </li>
                    ))
                  ) : (
                    <li>Awaiting activity…</li>
                  )}
                </ul>
              </div>
            </SectionCard>
          </div>
        </main>
      </div>
    </div>
  );
}
