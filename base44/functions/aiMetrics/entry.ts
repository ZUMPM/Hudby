// Read-only DeepSeek rate-limit + monitoring snapshot. Admin-only.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { getMetrics, LIMITS } from '../../shared/rateLimiter.ts';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admin only' }, { status: 403 });

    const metrics = await getMetrics(base44);
    return Response.json(metrics);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}