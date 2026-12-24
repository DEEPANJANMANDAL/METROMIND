import { applySecurityHeaders, VercelLikeRequest, VercelLikeResponse } from './_utils';

export default function handler(req: VercelLikeRequest, res: VercelLikeResponse): void {
  applySecurityHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  res.status(200).json({
    ok: true,
    service: 'MetroMind AI Command Server',
    aiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ),
  });
}
