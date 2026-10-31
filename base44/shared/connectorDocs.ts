import { getProviderById } from "./connectorCatalog.ts";
import { fetchConnectorDocsContext } from "../functions/codeBuilder/webKnowledge.ts";

export function getSelectedConnectorDocsSources(
  connections: { provider_id: string; provider_name?: string }[],
): { id: string; name: string; docs_url: string }[] {
  return connections.flatMap((connection) => {
    const provider = getProviderById(connection.provider_id);
    return provider?.docs_url
      ? [{
        id: connection.provider_id,
        name: provider.name || connection.provider_name ||
          connection.provider_id,
        docs_url: provider.docs_url,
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
      providers.map(({ name, docs_url }) => ({ name, docs_url })),
      request,
    )
    : "";
}
