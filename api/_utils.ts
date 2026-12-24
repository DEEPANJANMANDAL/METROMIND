import { GoogleGenAI } from '@google/genai';

export interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

const AI_RATE_LIMIT_MAX = 15;
const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const rateBuckets = new Map<string, number[]>();

export function applySecurityHeaders(req: VercelLikeRequest, res: VercelLikeResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const rawOrigin = req.headers.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  const appUrl = process.env.APP_URL;
  if (origin && appUrl && origin === appUrl.replace(/\/$/, '')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
}

export function enforceRateLimit(req: VercelLikeRequest, res: VercelLikeResponse): boolean {
  const rawFwd = req.headers['x-forwarded-for'];
  const fwd = Array.isArray(rawFwd) ? rawFwd[0] : rawFwd;
  const clientIp = (fwd?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown').slice(0, 64);

  const now = Date.now();
  const windowStart = now - AI_RATE_LIMIT_WINDOW_MS;
  const recent = (rateBuckets.get(clientIp) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= AI_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + AI_RATE_LIMIT_WINDOW_MS - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Rate limit reached (${AI_RATE_LIMIT_MAX} AI requests/minute). Calculated simulation metrics remain available immediately.`,
    });
    return false;
  }

  recent.push(now);
  rateBuckets.set(clientIp, recent);
  if (rateBuckets.size > 500) {
    for (const [ip, timestamps] of rateBuckets.entries()) {
      const alive = timestamps.filter((ts) => ts > windowStart);
      if (alive.length === 0) rateBuckets.delete(ip);
      else rateBuckets.set(ip, alive);
    }
  }
  return true;
}

export function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const unfenced = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

export function parseRequestBody(rawBody: unknown): Record<string, unknown> | null {
  if (typeof rawBody === 'string') {
    if (Buffer.byteLength(rawBody, 'utf8') > 256 * 1024) return null;
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  return null;
}
