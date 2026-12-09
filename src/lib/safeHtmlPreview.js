const PREVIEW_CSP = [
  "default-src 'none'",
  "script-src 'none'",
  "style-src 'unsafe-inline' data:",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");

export function isPreviewableHtml(source, language = "") {
  const lang = String(language || "").trim().toLowerCase();
  if (["html", "htm", "xhtml", "html5"].includes(lang)) return true;
  if (lang) return false;
  return /^\s*(?:<!doctype\s+html\b|<html\b)/i.test(String(source || ""));
}

export function createStaticHtmlPreviewDocument(source) {
  const html = String(source || "");
  const csp = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">`;
  const viewport = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  const headTags = csp + viewport;
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (head) => head + headTags);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (root) => root + "<head>" + headTags + "</head>");
  }
  return "<!doctype html><html><head>" + headTags + "</head><body>" + html + "</body></html>";
}
