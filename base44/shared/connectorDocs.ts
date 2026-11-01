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
  const seen = new Set<string>();
  return connections.flatMap((connection) => {
    if (seen.has(connection.provider_id)) return [];
    seen.add(connection.provider_id);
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

type ConnectorDocsProvider = {
  id: string;
  name: string;
  docs_url: string;
  allowed_origins: string[];
};

type ConnectorDocsToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: {
        provider_id: {
          type: "string";
          enum: string[];
          description: string;
        };
        path_or_url: {
          type: "string";
          description: string;
        };
      };
      required: string[];
      additionalProperties: boolean;
    };
  };
};

export function createConnectorDocsTool(
  projectMode: boolean,
  providers: ConnectorDocsProvider[],
): {
  name: string;
  info: { kind: "documentation"; providers: ConnectorDocsProvider[] };
  definition: ConnectorDocsToolDefinition;
} | null {
  if (!projectMode || !providers.length) return null;
  const name = "hudby_read_connector_docs";
  return {
    name,
    info: { kind: "documentation", providers },
    definition: {
      type: "function",
      function: {
        name,
        description:
          "Read a page from the official documentation of a connector available to this App Builder task. Use this when supplied documentation snippets are not enough. Only selected providers and curated official HTTPS documentation origins are allowed.",
        parameters: {
          type: "object",
          properties: {
            provider_id: {
              type: "string",
              enum: providers.map((provider) => provider.id),
              description: "The selected connector provider ID.",
            },
            path_or_url: {
              type: "string",
              description:
                "A relative documentation path or an absolute HTTPS URL on that provider's official documentation origin.",
            },
          },
          required: ["provider_id", "path_or_url"],
          additionalProperties: false,
        },
      },
    },
  };
}

export async function getSelectedConnectorDocsContext(
  connections: { provider_id: string; provider_name?: string }[],
  request: string,
): Promise<string> {
  const providers = getSelectedConnectorDocsSources(connections);
  return providers.length
    ? await fetchConnectorDocsContext(
      providers.map(({ name, docs_url, allowed_origins }) => ({
        name,
        docs_url,
        allowed_origins,
      })),
      request,
    )
    : "";
}
