import { getProviderById } from "./connectorCatalog.ts";
import { fetchConnectorDocsContext } from "../functions/codeBuilder/webKnowledge.ts";

// Extra official documentation origins for providers whose developer docs live on a separate subdomain.
// These are explicit, provider-specific allowlists; never derive allowed hosts from model output.
const OFFICIAL_DOC_ORIGINS: Record<string, string[]> = {
  cloudflare: ["https://developers.cloudflare.com"],
  netlify: ["https://docs.netlify.com"],
  stripe: ["https://docs.stripe.com"],
  paypal: ["https://developer.paypal.com"],
  make: ["https://developers.make.com"],
  zapier: ["https://docs.zapier.com"],
};

export function getSelectedConnectorDocsSources(
  connections: { provider_id: string; provider_name?: string }[],
): { id: string; name: string; docs_url: string; allowed_origins: string[] }[] {
  return connections.flatMap((connection) => {
    const provider = getProviderById(connection.provider_id);
    return provider?.docs_url
      ? [{
        id: connection.provider_id,
        name: provider.name || connection.provider_name ||
          connection.provider_id,
        docs_url: provider.docs_url,
        allowed_origins: OFFICIAL_DOC_ORIGINS[connection.provider_id] || [],
      }]
      : [];
  });
}

export async function getSelectedConnectorDocsContext(
  connections: { provider_id: string; provider_name?: string }[],
  request: string,
): Promise<string> {
  const providers = getSelectedConnectorDocsSources(connections);
  return providers.length
    ? await fetchConnectorDocsContext(
      providers.map(({ name, docs_url, allowed_origins }) => ({ name, docs_url, allowed_origins })),
      request,
    )
    : "";
}
