import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic in-memory sliding-window rate limiter for AI proxy endpoints (zero extra deps)
const aiRateBuckets = new Map<string, number[]>();
const AI_RATE_LIMIT_MAX = 15;
const AI_RATE_LIMIT_WINDOW_MS = 60_000;

function checkAiRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const now = Date.now();
  const windowStart = now - AI_RATE_LIMIT_WINDOW_MS;
  const recent = (aiRateBuckets.get(clientIp) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= AI_RATE_LIMIT_MAX) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + AI_RATE_LIMIT_WINDOW_MS - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Rate limit reached (${AI_RATE_LIMIT_MAX} AI requests/minute). Calculated simulation metrics remain available immediately.`,
    });
    return;
  }

  recent.push(now);
  aiRateBuckets.set(clientIp, recent);
  // Periodically prune stale IP buckets to bound memory
  if (aiRateBuckets.size > 500) {
    for (const [ip, timestamps] of aiRateBuckets.entries()) {
      const alive = timestamps.filter((ts) => ts > windowStart);
      if (alive.length === 0) {
        aiRateBuckets.delete(ip);
      } else {
        aiRateBuckets.set(ip, alive);
      }
    }
  }
  next();
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const unfenced = trimmed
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

// Security headers & restricted CORS (same-origin + optional APP_URL only)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const origin = req.headers.origin;
  const appUrl = process.env.APP_URL;
  if (origin && appUrl && origin === appUrl.replace(/\/$/, '')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '256kb' }));

app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload exceeds 256 KB limit.' });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }
  next(err);
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'MetroMind AI Command Server',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.post('/api/ai/briefing', checkAiRateLimit, async (req, res) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a Gemini API key to enable live AI operational briefings.',
      });
      return;
    }

    const scenarioName = String(body.scenarioName ?? 'Active Metro Simulation').slice(0, 120);
    const metrics = body.metrics && typeof body.metrics === 'object' && !Array.isArray(body.metrics) ? body.metrics : {};
    const topRisks = Array.isArray(body.topRisks) ? body.topRisks.slice(0, 5) : [];
    const topCongested = Array.isArray(body.topCongested) ? body.topCongested.slice(0, 5) : [];
    const disruptions = Array.isArray(body.disruptions) ? body.disruptions.slice(0, 5) : [];
    const candidateStrategies = Array.isArray(body.candidateStrategies)
      ? body.candidateStrategies.slice(0, 5)
      : [];

    const promptInput = [
      `Analyze the current simulated metro network telemetry for scenario "${scenarioName}" and produce an actionable transit operations command briefing.`,
      `Live Metrics: ${JSON.stringify(metrics)}`,
      `Top Predictive Failure Risks: ${JSON.stringify(topRisks)}`,
      `Most Congested Stations: ${JSON.stringify(topCongested)}`,
      `Active Disruptions: ${JSON.stringify(disruptions)}`,
      `Candidate Optimization Strategies: ${JSON.stringify(candidateStrategies)}`,
      'Ground every sentence strictly in the provided simulated metrics, station names, and strategies. Do not invent sensor hardware or real-world claims.',
    ].join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction:
        'You are the MetroMind AI Chief Operations Advisor for a simulated urban rail control center. Be concise, quantitative, and strictly operational.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: {
              type: 'string',
              description: '2-3 sentence synthesis of current simulated network health and primary bottleneck.',
            },
            rootCauseAssessment: {
              type: 'string',
              description: 'Technical explanation connecting predictive risks, disruptions, and passenger buildup.',
            },
            priorityActions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  priority: { type: 'string', enum: ['P1', 'P2', 'P3'] },
                  action: { type: 'string' },
                  expectedImpact: { type: 'string' },
                },
                required: ['priority', 'action', 'expectedImpact'],
              },
            },
            passengerAdvisory: {
              type: 'string',
              description: 'Clear 1-sentence concourse PA / digital signage advisory for passengers.',
            },
          },
          required: [
            'executiveSummary',
            'rootCauseAssessment',
            'priorityActions',
            'passengerAdvisory',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received from Gemini Interactions API.' });
      return;
    }

    const parsed = extractJsonObject(rawText);
    if (!parsed || typeof parsed.executiveSummary !== 'string' || !parsed.executiveSummary.trim()) {
      res.status(502).json({ error: 'Received an invalid structured briefing from the AI service.' });
      return;
    }

    const rawActions = Array.isArray(parsed.priorityActions) ? parsed.priorityActions : [];
    const priorityActions = rawActions
      .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === 'object')
      .slice(0, 5)
      .map((a) => ({
        priority: a.priority === 'P1' || a.priority === 'P2' || a.priority === 'P3' ? a.priority : 'P2',
        action: String(a.action ?? '').slice(0, 260),
        expectedImpact: String(a.expectedImpact ?? '').slice(0, 260),
      }))
      .filter((a) => a.action.length > 0);

    res.json({
      executiveSummary: parsed.executiveSummary.slice(0, 1200),
      rootCauseAssessment: String(parsed.rootCauseAssessment ?? '').slice(0, 1200),
      priorityActions,
      passengerAdvisory: String(parsed.passengerAdvisory ?? '').slice(0, 400),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('AI Briefing Error:', message);
    if (status === 429) {
      res.status(429).json({
        error: 'AI provider quota limit reached temporarily. Please retry later; live simulation metrics remain active.',
      });
      return;
    }
    res.status(500).json({ error: 'Unable to generate AI operational briefing right now. Please try again shortly.' });
  }
});

app.post('/api/ai/copilot', checkAiRateLimit, async (req, res) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const question = String(body.question ?? '').trim().slice(0, 500);
    if (!question) {
      res.status(400).json({ error: 'Question cannot be empty.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Showing verified calculated simulation metrics only.',
      });
      return;
    }

    const calculated = body.calculated && typeof body.calculated === 'object' && !Array.isArray(body.calculated)
      ? body.calculated
      : {};
    const snapshot = body.snapshot && typeof body.snapshot === 'object' && !Array.isArray(body.snapshot)
      ? body.snapshot
      : {};

    const promptInput = [
      `Operator Question: "${question}"`,
      `Calculated Simulation Facts (authoritative ground truth — do NOT alter or invent any metric): ${JSON.stringify(calculated)}`,
      `Additional Network Snapshot: ${JSON.stringify(snapshot)}`,
      'Provide a concise, operator-grade explanation synthesizing these exact calculated findings, plus 2-3 immediate verification/mitigation steps requiring human approval where infrastructure maintenance is involved. Never claim real-world sensor access or invent unprovided numbers.',
    ].join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction:
        'You are MetroMind Copilot, an AI operations assistant inside a simulated metro control center. You must distinguish clearly between heuristic predictive estimates and live simulation metrics, and you must NEVER fabricate metrics not present in the JSON payload.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            explanation: {
              type: 'string',
              description: '2-4 sentence grounded operational explanation answering the user question using only provided metrics.',
            },
            recommendedSteps: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 concrete operator verification or service management steps.',
            },
          },
          required: ['explanation', 'recommendedSteps'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received from Gemini Interactions API.' });
      return;
    }

    const parsed = extractJsonObject(rawText);
    if (!parsed || typeof parsed.explanation !== 'string' || !parsed.explanation.trim()) {
      res.status(502).json({ error: 'Received an invalid structured response from the AI service.' });
      return;
    }

    res.json({
      explanation: parsed.explanation.slice(0, 1500),
      recommendedSteps: Array.isArray(parsed.recommendedSteps)
        ? parsed.recommendedSteps.map((s) => String(s).slice(0, 300)).filter(Boolean).slice(0, 4)
        : [],
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('AI Copilot Error:', message);
    if (status === 429) {
      res.status(429).json({
        error: 'AI provider quota limit reached temporarily. Verified calculated simulation facts remain available above.',
      });
      return;
    }
    res.status(500).json({ error: 'Unable to generate Copilot synthesis right now. Calculated simulation facts remain available.' });
  }
});

// JSON 404 for unknown API paths so clients never get HTML on API typos
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MetroMind AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
