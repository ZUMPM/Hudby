import Favicon from "@/components/connectors/Favicon";
import { MENTION_SLOT } from "@/components/hudby/connectorMentionDisplay";

export default function ConnectorInputMention({ name, connector }) {
  let domain = "";
  try { domain = connector?.provider_url ? new URL(connector.provider_url).hostname : ""; } catch {}
  return (
    <span className="connector-input-mention">
      <span className="relative">
        <span className="invisible">{MENTION_SLOT}</span>
        <span className="absolute left-0 top-1/2 -translate-y-1/2" style={{ width: "0.95em", height: "0.95em" }}>
          <Favicon
            domain={domain}
            url={connector?.favicon_url}
            size={14}
            style={{ width: "100%", height: "100%", borderRadius: "0.15em" }}
          />
        </span>
      </span>
      {name}
    </span>
  );
}