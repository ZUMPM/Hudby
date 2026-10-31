// App-level OAuth clients per provider (one registration shared by all users; tokens stay per user),
// plus honest per-provider status tracking in ProviderAudit.
// OAuthApp records are service-role only — RLS denies every app user.
import { APP_URL, CLIENT_METADATA_URL, REDIRECT_URI } from './connectorCatalog.ts';
import { dynamicClientRegister, pickTokenAuthMethod } from './mcpClient.ts';

export async function getStoredApp(base44: any, key: string) {
  const page = await base44.asServiceRole.entities.OAuthApp.filter({ provider_id: key }, { limit: 1 });
  return page.items?.[0] || null;
}

function toClient(key: string, rec: any) {
  return {
    key,
    client_id: rec.client_id,
    client_secret: rec.client_secret || '',
    token_auth_method: rec.token_auth_method || pickTokenAuthMethod({}, !!rec.client_secret),
    source: rec.source,
  };
}

// Order: stored client (admin-entered or previously auto-registered) → new DCR registration
// → Client ID Metadata Document → null (needs an admin-registered app).
export async function resolveClient(base44: any, key: string, metadata: any) {
  const issuer = metadata.issuer || '';
  const stored = await getStoredApp(base44, key);
  if (stored) {
    const sameIssuer = !stored.issuer || stored.issuer === issuer;
    // DCR clients are bound to the redirect URI used at registration. Reuse only
    // clients registered for the current Hudby callback; legacy Base44 clients
    // must be replaced with a fresh provider registration.
    const sameRedirect = stored.source !== 'dcr' || stored.redirect_uri === REDIRECT_URI;
    if (stored.source === 'manual' || (sameIssuer && sameRedirect)) {
      return { client: toClient(key, stored), dcrError: '' };
    }
  }
  let dcrError = '';
  if (metadata.registration_endpoint) {
    try {
      const reg = await dynamicClientRegister(metadata.registration_endpoint, REDIRECT_URI, metadata, APP_URL);
      const rec = {
        provider_id: key,
        client_id: reg.client_id,
        client_secret: reg.client_secret || '',
        token_auth_method: reg.token_endpoint_auth_method,
        issuer,
        source: 'dcr',
        redirect_uri: REDIRECT_URI,
        registered_at: new Date().toISOString(),
      };
      if (stored) await base44.asServiceRole.entities.OAuthApp.update(stored.id, rec);
      else await base44.asServiceRole.entities.OAuthApp.create(rec);
      return { client: toClient(key, rec), dcrError: '' };
    } catch (e) {
      dcrError = e.message;
      console.warn(`[oauthApps] DCR failed for ${key}:`, e.message);
    }
  }
  if (metadata.client_id_metadata_document_supported) {
    return {
      client: { key, client_id: CLIENT_METADATA_URL, client_secret: '', token_auth_method: 'none', source: 'cimd' },
      dcrError,
    };
  }
  return { client: null, dcrError };
}

export async function forgetDcrClient(base44: any, key: string) {
  if (!key) return;
  const stored = await getStoredApp(base44, key);
  if (stored?.source === 'dcr') await base44.asServiceRole.entities.OAuthApp.delete(stored.id);
}

export async function saveManualApp(base44: any, key: string, clientId: string, clientSecret: string, metadata: any) {
  const rec = {
    provider_id: key,
    client_id: clientId,
    client_secret: clientSecret || '',
    token_auth_method: pickTokenAuthMethod(metadata, !!clientSecret),
    issuer: metadata?.issuer || '',
    source: 'manual',
    registered_at: new Date().toISOString(),
  };
  const stored = await getStoredApp(base44, key);
  if (stored) await base44.asServiceRole.entities.OAuthApp.update(stored.id, rec);
  else await base44.asServiceRole.entities.OAuthApp.create(rec);
}

async function getAudit(base44: any, providerId: string) {
  const page = await base44.asServiceRole.entities.ProviderAudit.filter({ provider_id: providerId }, { limit: 1 });
  return page.items?.[0] || null;
}

// Called only after a real sign-in AND tool discovery succeeded.
export async function markVerified(base44: any, providerId: string) {
  const now = new Date().toISOString();
  const audit = await getAudit(base44, providerId);
  if (audit) await base44.asServiceRole.entities.ProviderAudit.update(audit.id, { verified_at: now, last_error: '' });
  else await base44.asServiceRole.entities.ProviderAudit.create({ provider_id: providerId, verified_at: now, checked_at: now });
}

export async function recordFailure(base44: any, providerId: string, message: string) {
  const audit = await getAudit(base44, providerId);
  if (audit) await base44.asServiceRole.entities.ProviderAudit.update(audit.id, { last_error: String(message).slice(0, 500) });
}