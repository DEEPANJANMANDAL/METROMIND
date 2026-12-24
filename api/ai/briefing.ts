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

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in environment variables. Add a Gemini API key to enable live AI operational briefings.',
      });
      return;
    }

    const scenarioName = String(body.scenarioName ?? 'Active Metro Simulation').slice(0, 120);
    const metrics =
      body.metrics && typeof body.metrics === 'object' && !Array.isArray(body.metrics)
        ? body.metrics
        : {};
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
            executiveSummary: { type: 'string' },
            rootCauseAssessment: { type: 'string' },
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
            passengerAdvisory: { type: 'string' },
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

    res.status(200).json({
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
    res
      .status(500)
      .json({ error: 'Unable to generate AI operational briefing right now. Please try again shortly.' });
  }
}
