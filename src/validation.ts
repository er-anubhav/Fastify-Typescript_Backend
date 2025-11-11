import { z } from 'zod';
import crypto from 'crypto';

export const SampleSchema = z.object({
  name: z.string(),
  value: z.number(),
  unit: z.string().optional()
});

export const PayloadSchema = z.object({
  probeId: z.string(),
  timestamp: z.string(),
  seq: z.number().optional(),
  samples: z.array(SampleSchema),
  diagnostics: z.record(z.any()).optional(),
  metadata: z.record(z.any()).optional(),
  signature: z.string()
});

// canonicalize: deterministic object for HMAC - keep ordering fixed
export function canonicalizeForHmac(payload: any) {
  return JSON.stringify({
    probeId: payload.probeId,
    timestamp: payload.timestamp,
    seq: payload.seq ?? null,
    samples: payload.samples ?? [],
    diagnostics: payload.diagnostics ?? null,
    metadata: payload.metadata ?? null
  });
}

export function verifyHMAC(secret: string, payload: any) {
  const canonical = canonicalizeForHmac(payload);
  const algo = process.env.HMAC_ALGO || 'sha256';
  const h = crypto.createHmac(algo, secret).update(canonical).digest('hex');
  return h === payload.signature;
}
