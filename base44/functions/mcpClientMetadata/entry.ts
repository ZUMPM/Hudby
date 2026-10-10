// Public OAuth Client ID Metadata Document. Authorization servers that support CIMD fetch this URL
// (used as the client_id) to learn who Echo AI is — no per-provider registration needed.
// Contains only public information.
import { APP_URL, CLIENT_METADATA_URL, REDIRECT_URI } from '../../shared/connectorCatalog.ts';

export default async function(req) {
  try {
    return Response.json({
      client_id: CLIENT_METADATA_URL,
      client_name: 'Echo AI',
      client_uri: APP_URL,
      redirect_uris: [REDIRECT_URI],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}