"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayloadSchema = exports.SampleSchema = void 0;
exports.canonicalizeForHmac = canonicalizeForHmac;
exports.verifyHMAC = verifyHMAC;
const zod_1 = require("zod");
const crypto_1 = __importDefault(require("crypto"));
exports.SampleSchema = zod_1.z.object({
    name: zod_1.z.string(),
    value: zod_1.z.number(),
    unit: zod_1.z.string().optional()
});
exports.PayloadSchema = zod_1.z.object({
    probeId: zod_1.z.string(),
    timestamp: zod_1.z.string(),
    seq: zod_1.z.number().optional(),
    samples: zod_1.z.array(exports.SampleSchema),
    diagnostics: zod_1.z.record(zod_1.z.any()).optional(),
    metadata: zod_1.z.record(zod_1.z.any()).optional(),
    signature: zod_1.z.string()
});
// canonicalize: deterministic object for HMAC - keep ordering fixed
function canonicalizeForHmac(payload) {
    return JSON.stringify({
        probeId: payload.probeId,
        timestamp: payload.timestamp,
        seq: payload.seq ?? null,
        samples: payload.samples ?? [],
        diagnostics: payload.diagnostics ?? null,
        metadata: payload.metadata ?? null
    });
}
function verifyHMAC(secret, payload) {
    const canonical = canonicalizeForHmac(payload);
    const algo = process.env.HMAC_ALGO || 'sha256';
    const h = crypto_1.default.createHmac(algo, secret).update(canonical).digest('hex');
    return h === payload.signature;
}
