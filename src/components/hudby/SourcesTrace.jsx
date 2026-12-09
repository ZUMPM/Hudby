import { useMemo, useState } from "react";
import { Globe, ArrowUpRight } from "lucide-react";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger,
  TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";

/**
 * shadcn AI Elements Sources pattern: one compact Trace line, expanding to links only.
 * Trailing source summaries/snippets are intentionally omitted from the rendered source list.
 */
export function splitSourcesSection(markdown = "") {
  let text = String(markdown || "");
  const extracted = [];
  const fence = String.fromCharCode(96).repeat(3);
  const legacySourceBlock = new RegExp(fence + "hudby-sources\\s*([\\s\\S]*?)" + fence, "gi");
  text = text.replace(legacySourceBlock, (_match, raw) => {
    try {
      const payload = JSON.parse(String(raw || "").trim());
      if (Array.isArray(payload?.sources)) extracted.push(...payload.sources);
    } catch { /* Ignore malformed legacy source metadata. */ }
    return "";
  });
  const lines = text.split("\n");
  let headingIndex = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (/^\s{0,3}#{0,3}\s*(?:sources(?:\s+used)?|references|citations)\s*:?\s*$/i.test(lines[i])) {
      headingIndex = i;
      break;
    }
  }
  if (headingIndex < 0) return { body: text.trimEnd(), sources: [...new Map(extracted.map((source) => [source.url, source])).values()] };

  const sourceLines = lines.slice(headingIndex + 1);
  const sources = [...extracted];
  for (const line of sourceLines) {
    // Extract source links even when a provider appends descriptive snippets or metadata on the same line.
    const markdownLinks = [...line.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)(?:\s+[^)]*)?\)/gi)];
    for (const match of markdownLinks) {
      try {
        const parsed = new URL(match[2]);
        if (["http:", "https:"].includes(parsed.protocol)) {
          sources.push({ url: parsed.href, title: match[1].trim() || parsed.hostname.replace(/^www\./, "") });
        }
      } catch {}
    }
    const plainUrls = line.match(/https?:\/\/[^\s)<>]+/gi) || [];
    for (const rawUrl of plainUrls) {
      try {
        const parsed = new URL(rawUrl.replace(/[.,;]+$/, ""));
        if (["http:", "https:"].includes(parsed.protocol) && !sources.some((source) => source.url === parsed.href)) {
          sources.push({ url: parsed.href, title: parsed.hostname.replace(/^www\./, "") });
        }
      } catch {}
    }
  }
  const unique = [...new Map(sources.map((source) => [source.url, source])).values()];
  if (!unique.length) return { body: text, sources: [] };
  // Remove the bulky generated source card/list from the answer; the compact Sources trace replaces it.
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
      <Trace>
        <TraceCollapsible open={open} onOpenChange={setOpen}>
          <TraceCollapsibleTrigger aria-label={open ? "Hide sources" : "View sources"}>
            <TraceLine className="hudby-sources-trace__trigger">
              <TraceIcon><Globe size={12} /></TraceIcon>
              <TraceTitle>Used {uniqueSources.length} {uniqueSources.length === 1 ? "source" : "sources"}</TraceTitle>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="hudby-sources-trace__list">
            <Trace className="grid gap-0.5">
              {uniqueSources.map((source) => {
                let title = source.title;
                let hostname = "";
                try {
                  const parsed = new URL(source.url);
                  hostname = parsed.hostname.replace(/^www\./, "");
                  title = title || hostname;
                } catch {}
                return (
                  <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="hudby-sources-trace__link">
                    <TraceLine className="w-full max-w-full">
                      <TraceIcon><Globe size={11} /></TraceIcon>
                      <TraceTitle>
                        <span className="hudby-sources-trace__details">
                          <span>{title}</span>
                          <span className="hudby-sources-trace__hostname">{hostname}</span>
                          <span className="sr-only"> (opens in a new tab)</span>
                        </span>
                      </TraceTitle>
                      <TraceIcon><ArrowUpRight size={11} /></TraceIcon>
                    </TraceLine>
                  </a>
                );
              })}
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    </div>
  );
}
