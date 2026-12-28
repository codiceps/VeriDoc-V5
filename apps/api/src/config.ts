import { z } from 'zod';

try {
  process.loadEnvFile(new URL('../.env', import.meta.url));
} catch {
  // No .env file: use the process environment.
}

export const config = z
  .object({
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().default(3000),
    PUBLIC_WEB_URL: z
      .url({ protocol: /^https?$/ })
      .refine((v) => !v.includes(','), 'must be a single URL')
      .transform((v) => v.replace(/\/+$/, '')),
    CORS_ORIGINS: z.string().transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
    MASTER_KEY: z.string().min(32),
    /** Number of reverse proxies in front of the API. Leave 0 when clients connect directly, or they could fake their address. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  })
  .parse(process.env);

export const ORG = 'STMIK IKMI Cirebon';
