import { createApiApp } from '../server.ts';

const app = createApiApp();

export default function handler(req: any, res: any) {
  // Ensure rewritten Vercel requests always expose the full /api/... path + query string to Express
  const rawUrl = String(req?.url || '');
  const qIdx = rawUrl.indexOf('?');
  const pathOnly = qIdx !== -1 ? rawUrl.slice(0, qIdx) : rawUrl;
  const rawQs = qIdx !== -1 ? rawUrl.slice(qIdx) : '';

  if (
    !pathOnly ||
    pathOnly === '/' ||
    pathOnly === '/api' ||
    pathOnly === '/api/' ||
    pathOnly === '/api/index' ||
    pathOnly === '/api/index.ts'
  ) {
    const orig =
      (req?.headers?.['x-vercel-original-url'] as string | undefined) ||
      (req?.headers?.['x-rewrite-url'] as string | undefined) ||
      (req?.headers?.['x-forwarded-uri'] as string | undefined) ||
      (req?.headers?.['x-invoke-path'] as string | undefined) ||
      '';
    if (orig && orig.startsWith('/api/')) {
      const origHasQs = orig.includes('?');
      req.url = origHasQs || !rawQs ? orig : `${orig}${rawQs}`;
    }
  }
  return app(req, res);
}
