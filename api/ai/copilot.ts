import {
  applySecurityHeaders,
  enforceRateLimit,
  extractJsonObject,
  getGeminiClient,
  parseRequestBody,
  VercelLikeRequest,
  VercelLikeResponse,
} from '../_utils';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  applySecurityHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  if (!enforceRateLimit(req, res)) return;

  try {
    const body = parseRequestBody(req.body);
    if (!body) {
      res.status(400).json({ error: 'Request body must be a valid JSON object.' });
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
        error:
          'GEMINI_API_KEY is not configured in environment variables. Showing verified calculated simulation metrics only.',
      });
      return;
    }

    const calculated =
      body.calculated && typeof body.calculated === 'object' && !Array.isArray(body.calculated)
        ? body.calculated
        : {};
    const snapshot =
      body.snapshot && typeof body.snapshot === 'object' && !Array.isArray(body.snapshot)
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
            explanation: { type: 'string' },
            recommendedSteps: {
              type: 'array',
              items: { type: 'string' },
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

    res.status(200).json({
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
    res.status(500).json({
      error: 'Unable to generate Copilot synthesis right now. Calculated simulation facts remain available.',
    });
  }
}
