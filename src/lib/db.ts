import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Neon suspends an idle database and takes a few seconds to wake it. Prisma's default
// 5-second connect timeout is sometimes shorter than that, which showed up as
// "Can't reach database server" (P1001) on cold requests. Give the wake-up more time.
function databaseUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("connect_timeout")) url.searchParams.set("connect_timeout", "20");
    if (!url.searchParams.has("pool_timeout")) url.searchParams.set("pool_timeout", "20");
    return url.toString();
  } catch {
    return raw;
  }
}

export function getDb() {
  if (!globalForPrisma.prisma) {
    const url = databaseUrl();
    globalForPrisma.prisma = url ? new PrismaClient({ datasourceUrl: url }) : new PrismaClient();
  }
  return globalForPrisma.prisma;
}

const RETRYABLE = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

function isConnectionError(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (code && RETRYABLE.has(code)) return true;
  const name = (error as { name?: string } | null)?.name;
  return name === "PrismaClientInitializationError";
}

/** Runs a database call again when the connection fails (cold Neon start, dropped socket). */
export async function withDbRetry<T>(run: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await run();
    } catch (error) {
      last = error;
      if (!isConnectionError(error) || i === attempts - 1) break;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
    }
  }
  throw last;
}
