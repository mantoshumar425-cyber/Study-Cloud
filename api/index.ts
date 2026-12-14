import { createApiApp } from '../server.ts';

const app = createApiApp();

export default function handler(req: any, res: any) {
  // Ensure rewritten Vercel requests always expose the full /api/... path to Express
  const rawUrl = String(req?.url || '');
  if (!rawUrl || rawUrl === '/api' || rawUrl === '/api/' || rawUrl.startsWith('/api/index')) {
    const orig =
      (req?.headers?.['x-vercel-original-url'] as string | undefined) ||
      (req?.headers?.['x-invoke-path'] as string | undefined) ||
      '';
    if (orig && orig.startsWith('/api/')) {
      const qIdx = rawUrl.indexOf('?');
      const qs = qIdx !== -1 && !orig.includes('?') ? rawUrl.slice(qIdx) : '';
      req.url = `${orig}${qs}`;
    }
  }
  return app(req, res);
}
