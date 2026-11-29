import { createClientFromRequest } from 'hudby:supabase-compat';
import { accountAccessErrorResponse, requireActiveUserForRequest } from '../../shared/mfa.ts';
import { secrets } from 'hudby:runtime';
import { CATALOG, getProviderById, REDIRECT_URI } from '../../shared/connectorCatalog.ts';
import { probeServer } from '../../shared/mcpClient.ts';
import { resolveClient, saveManualApp } from '../../shared/oauthApps.ts';

// Admin-only: audit every provider's live auth method, and store app-level OAuth credentials.

async function auditProvider(base44, p) {
  const base = {
    provider_id: p.id, mcp_url: p.mcp_url || '', checked_at: new Date().toISOString(),
    issuer: '', scopes: [], app_configured: false, last_error: '', missing: '',
  };
  if (!p.mcp_url) {
    return { ...base, auth_mode: 'custom_url', readiness: 'needs_server_url',
      missing: `${p.name} has no official remote MCP server. Each user connects their own MCP server URL and API key.` };
  }
  const probe = await probeServer(p.mcp_url);
  if (probe.mode === 'unavailable') {
    return { ...base, auth_mode: 'unreachable', readiness: 'unavailable', last_error: String(probe.error || '').slice(0, 500),
      missing: `The MCP server at ${p.mcp_url} didn't respond correctly.` };
  }
  if (probe.mode === 'none') return { ...base, auth_mode: 'none', readiness: 'ready' };
  if (probe.mode === 'token') {
    return { ...base, auth_mode: 'token', readiness: 'needs_user_key',
      missing: `${p.name}'s MCP server publishes no OAuth sign-in, so each user pastes their own API key or access token.` };
  }

  const { auth } = probe;
  const scoped = { ...base, issuer: auth.issuer, scopes: (probe.scope ? probe.scope.split(' ') : auth.scopes).slice(0, 25) };

  // Check for the configured GitHub OAuth app used for one-click sign-in.
  if (p.id === 'github') {
    const cid = secrets.get('GITHUB_CLIENT_ID');
    const csec = secrets.get('GITHUB_CLIENT_SECRET');
    if (cid && csec) {
      return { ...scoped, auth_mode: 'oauth_app', readiness: 'ready', app_configured: true };
    }
  }

  const { client, dcrError } = await resolveClient(base44, p.id, auth.metadata);
  if (client) {
    const mode = client.source === 'manual' ? 'oauth_app' : client.source === 'cimd' ? 'oauth_cimd' : 'oauth_dcr';
    return { ...scoped, auth_mode: mode, readiness: 'ready', app_configured: client.source === 'manual' };
  }
  const why = auth.metadata.registration_endpoint
    ? `automatic app registration was rejected (${dcrError})`
    : 'its sign-in server does not support automatic app registration';
  const missing = `${p.name} uses OAuth, but ${why}. Register an OAuth app once in ${p.name}'s developer portal with redirect URI ${REDIRECT_URI}, then add its client ID and secret here.`;
  return {
    ...scoped, auth_mode: 'oauth_app',
    readiness: p.token_ok ? 'needs_user_key' : 'needs_app',
    missing: p.token_ok ? `${missing} Until then, users can connect with a personal access token.` : missing,
  };
}

async function persist(base44, records) {
  const page = await base44.asServiceRole.entities.ProviderAudit.filter(
    { provider_id: { $in: records.map((r) => r.provider_id) } },
    { limit: 500, fields: ['provider_id'] }
  );
  const existing = new Map((page.items || []).map((a) => [a.provider_id, a.id]));
  const updates = records.filter((r) => existing.has(r.provider_id)).map((r) => ({ id: existing.get(r.provider_id), ...r }));
  const creates = records.filter((r) => !existing.has(r.provider_id));
  if (updates.length) await base44.asServiceRole.entities.ProviderAudit.bulkUpdate(updates);
  if (creates.length) await base44.asServiceRole.entities.ProviderAudit.bulkCreate(creates);
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    await requireActiveUserForRequest(user.id, req);
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));

    if (body.action === 'audit') {
      const ids = Array.isArray(body.provider_ids) ? body.provider_ids : null;
      const targets = ids ? CATALOG.filter((p) => ids.includes(p.id)) : CATALOG;
      const records = [];
      for (let i = 0; i < targets.length; i += 6) {
        const batch = targets.slice(i, i + 6);
        const results = await Promise.allSettled(batch.map((p) => auditProvider(base44, p)));
        results.forEach((r, j) => {
          records.push(r.status === 'fulfilled' ? r.value : {
            provider_id: batch[j].id, mcp_url: batch[j].mcp_url || '', auth_mode: 'unreachable', readiness: 'unavailable',
            checked_at: new Date().toISOString(), last_error: String(r.reason?.message || r.reason).slice(0, 500),
          });
        });
      }
      await persist(base44, records);
      const groups = {};
      records.forEach((r) => { (groups[r.readiness] = groups[r.readiness] || []).push(r.provider_id); });
      const needsApp = records.filter((r) => r.readiness === 'needs_app').map((r) => ({ id: r.provider_id, missing: r.missing }));
      return Response.json({ success: true, total: records.length, groups, needs_app: needsApp });
    }

    if (body.action === 'save_app') {
      const p = getProviderById(body.provider_id);
      if (!p?.mcp_url) return Response.json({ error: 'Unknown provider or no remote MCP server' }, { status: 400 });
      const clientId = String(body.client_id || '').trim();
      if (!clientId) return Response.json({ error: 'Client ID is required' }, { status: 400 });
      const probe = await probeServer(p.mcp_url);
      if (probe.mode !== 'oauth') return Response.json({ error: `${p.name}'s MCP server isn't asking for OAuth right now (${probe.error || probe.mode}).` }, { status: 400 });
      await saveManualApp(base44, p.id, clientId, String(body.client_secret || '').trim(), probe.auth.metadata);
      const record = await auditProvider(base44, p);
      await persist(base44, [record]);
      return Response.json({ success: true, audit: record });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    const accountError = accountAccessErrorResponse(error);
    if (accountError) return accountError;
    return Response.json({ error: error.message }, { status: 500 });
  }
}