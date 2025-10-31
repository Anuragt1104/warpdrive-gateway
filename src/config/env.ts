import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  GATEWAY_API_KEY: z.string().min(1).optional(),
  GATEWAY_BASE_URL: z
    .string()
    .url()
    .default("https://tpg.sanctum.so"),
  SOLANA_CLUSTER: z.enum(["mainnet", "devnet"]).default("devnet"),
  RPC_ENDPOINT: z.string().url().optional(),
});

type ServerEnv = z.infer<typeof serverEnvSchema>;

const parsedEnv = serverEnvSchema.safeParse({
  NODE_ENV: process.env.NODE_ENV ?? "development",
  GATEWAY_API_KEY: process.env.GATEWAY_API_KEY,
  GATEWAY_BASE_URL:
    process.env.GATEWAY_BASE_URL ?? "https://tpg.sanctum.so",
  SOLANA_CLUSTER: process.env.SOLANA_CLUSTER ?? "devnet",
  RPC_ENDPOINT: process.env.RPC_ENDPOINT,
});

if (!parsedEnv.success) {
  console.error("Invalid environment configuration", parsedEnv.error.flatten());
  throw new Error("Failed to parse environment variables");
}

export const serverEnv: ServerEnv = parsedEnv.data;

export const isProduction = serverEnv.NODE_ENV === "production";

export function assertGatewayCredentials(
  env: ServerEnv = serverEnv,
): asserts env is ServerEnv & { GATEWAY_API_KEY: string } {
  if (!env.GATEWAY_API_KEY) {
    throw new Error(
      "GATEWAY_API_KEY is not configured. Please set it in your environment to call Sanctum Gateway.",
    );
  }
}

export function buildGatewayUrl(version: "v1" | "v0" = "v1") {
  assertGatewayCredentials(serverEnv);

  const url = new URL(
    `${serverEnv.GATEWAY_BASE_URL.replace(/\/$/, "")}/${version}/${serverEnv.SOLANA_CLUSTER}`,
  );

  url.searchParams.set("apiKey", serverEnv.GATEWAY_API_KEY);

  return url.toString();
}

export function getRpcEndpoint() {
  const endpoint = serverEnv.RPC_ENDPOINT;
  if (endpoint) {
    return endpoint;
  }

  return serverEnv.SOLANA_CLUSTER === "mainnet"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com";
}