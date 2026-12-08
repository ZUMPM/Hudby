import { useMemo, useState } from "react";
import { ChevronDown, Globe, ArrowUpRight } from "lucide-react";

/**
 * Compact shadcn AI Elements Sources-inspired trace.
 * Accepts source lists or extracts a trailing Sources section from Markdown.
 */
export function splitSourcesSection(markdown = "") {
  const text = String(markdown || "");
  const lines = text.split("\n");
  let headingIndex = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (/^\s{0,3}#{0,3}\s*(?:sources(?:\s+used)?|references|citations)\s*:?[\s]*$/i.test(lines[i])) {
      headingIndex = i;
      break;
    }
  }
  if (headingIndex < 0) return { body: text, sources: [] };

  const sourceLines = lines.slice(headingIndex + 1);
  const sources = [];
  for (const line of sourceLines) {
    const markdownLink = line.match(/^\s*(?:[-*+] |\d+[.)]\s*)?\[([^\]]+)\]\((https?:\/\/[^\s)]+)(?:\s+[^)]*)?\)\s*$/i);
    const plainUrl = line.match(/^\s*(?:[-*+] |\d+[.)]\s*)?(https?:\/\/\S+)\s*$/i);
    const url = markdownLink?.[2] || plainUrl?.[1];
    if (!url) continue;
    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) continue;
      sources.push({ url: parsed.href, title: markdownLink?.[1]?.trim() || parsed.hostname.replace(/^www\./, "") });
    } catch {}
  }
  const unique = [...new Map(sources.map((source) => [source.url, source])).values()];
  if (!unique.length) return { body: text, sources: [] };
  return { body: lines.slice(0, headingIndex).join("\n").trimEnd(), sources: unique };
}

export default function SourcesTrace({ sources = [] }) {
  const [open, setOpen] = useState(false);
  const uniqueSources = useMemo(() => {
    const valid = sources.filter((source) => {
      try { return ["http:", "https:"].includes(new URL(source.url).protocol); } catch { return false; }
    });
    return [...new Map(valid.map((source) => [source.url, source])).values()];
  }, [sources]);
  if (!uniqueSources.length) return null;

  return (
    <div className="hudby-sources-trace mt-3 max-w-full">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="hudby-sources-trace__trigger">
        <Globe size={12} aria-hidden="true" />
        <span>Used {uniqueSources.length} {uniqueSources.length === 1 ? "source" : "sources"}</span>
        <ChevronDown size={12} className={open ? "is-open" : ""} aria-hidden="true" />
      </button>
      {open && (
        <div className="hudby-sources-trace__list">
          {uniqueSources.map((source) => {
            let title = source.title;
            try { title = title || new URL(source.url).hostname.replace(/^www\./, ""); } catch {}
            return (
              <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="hudby-sources-trace__link">
                <Globe size={11} aria-hidden="true" />
                <span>{title}</span>
                <span className="sr-only"> (opens in a new tab)</span>
                <ArrowUpRight size={11} aria-hidden="true" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
