import { getProviderById } from "./connectorCatalog.ts";
import { fetchConnectorDocsContext } from "../functions/codeBuilder/webKnowledge.ts";

export async function getSelectedConnectorDocsContext(
  connections: { provider_id: string; provider_name?: string }[],
  request: string,
): Promise<string> {
  const providers = connections.map((connection) => {
    const provider = getProviderById(connection.provider_id);
    return provider?.docs_url
      ? {
        name: provider.name || connection.provider_name ||
          connection.provider_id,
        docs_url: provider.docs_url,
      }
      : null;
  }).filter(Boolean) as { name: string; docs_url: string }[];
  return providers.length
    ? await fetchConnectorDocsContext(providers, request)
    : "";
}
