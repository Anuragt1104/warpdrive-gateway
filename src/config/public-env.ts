import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SOLANA_CLUSTER: z.enum(["mainnet", "devnet"]).optional(),
  NEXT_PUBLIC_GATEWAY_BASE_URL: z.string().url().optional(),
});

const publicParsed = publicEnvSchema.parse({
  NEXT_PUBLIC_SOLANA_CLUSTER: process.env.NEXT_PUBLIC_SOLANA_CLUSTER,
  NEXT_PUBLIC_GATEWAY_BASE_URL: process.env.NEXT_PUBLIC_GATEWAY_BASE_URL,
});

export const publicEnv = {
  solanaCluster:
    publicParsed.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet",
  gatewayBaseUrl:
    publicParsed.NEXT_PUBLIC_GATEWAY_BASE_URL ?? "https://tpg.sanctum.so",
} as const;