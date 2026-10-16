import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { tokenizeConnectors } from "./ConnectorTokenTextarea";
import Favicon from "@/components/connectors/Favicon";

// Module-level cache so every ConnectorText instance shares a single fetch.
let _connectors = null;
let _promise = null;

function loadConnectors() {
  if (_connectors) return Promise.resolve(_connectors);
  if (!_promise) {
    _promise = base44.entities.ConnectorConnection.filter(
      { status: "connected" },
      { limit: 100, fields: ["provider_id", "provider_name", "favicon_url", "provider_url", "category"] }
    )
      .then((page) => { _connectors = page.items || []; return _connectors; })
      .catch(() => { _connectors = []; return _connectors; });
  }
  return _promise;
}

function MentionPill({ name, connector }) {
  let domain = "";
  try {
    domain = connector?.provider_url ? new URL(connector.provider_url).hostname : "";
  } catch {}
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 align-middle"
      style={{
        background: "rgba(139,92,246,0.14)",
        boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.25)",
      }}
    >
      <span
        className="inline-flex h-3.5 w-3.5 items-center justify-center overflow-hidden rounded-full shrink-0"
        style={{ background: "rgb(var(--hudby-surface-3-rgb))" }}
      >
        <Favicon domain={domain} url={connector?.favicon_url} size={14} />
      </span>
      <span style={{ color: "rgb(var(--hudby-accent-bright-rgb))", fontWeight: 500 }}>
        {name}
      </span>
    </span>
  );
}

// Renders text with /ConnectorName or @ConnectorName tokens as styled pills
// with favicons. Used in chat message bubbles to keep mentions visible after sending.
export default function ConnectorText({ text, connectors }) {
  const [list, setList] = useState(connectors || _connectors || []);

  useEffect(() => {
    if (connectors !== undefined) { setList(connectors); return; }
    loadConnectors().then(setList);
  }, [connectors]);

  if (!list || list.length === 0) return text;
  const tokens = tokenizeConnectors(text, list);
  if (tokens.length === 1 && tokens[0].type === "text") return text;
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === "text") return <span key={i}>{tok.content}</span>;
        return <MentionPill key={i} name={tok.name} connector={tok.connector} />;
      })}
    </>
  );
}