/**
 * Remove only known model/transport terminators accidentally appended after a complete
 * generated file. Markers anywhere else are rejected by validateGeneratedFile.
 */
export function stripGeneratedTransportArtifacts(content: string): string {
  let source = String(content || "").replace(/^\uFEFF/, "").trimEnd();
  const marker =
    /(?:\r?\n[ \t]*)?(?:<\/content>|<\/parameter>|<\/｜｜DSML｜｜ parameter>)\s*$/u;
  while (marker.test(source)) source = source.replace(marker, "").trimEnd();
  return source;
}

/**
 * Conservative pre-commit structural checks for formats we can validate without
 * executing untrusted generated application code in the Edge Function runtime.
 * Unsupported languages deliberately pass through to the hosting build.
 */
export function validateGeneratedFile(
  path: string,
  content: string,
  packageType?: string | null,
): { valid: boolean; message: string } {
  const filePath = String(path || "").toLowerCase();
  const source = String(content || "").replace(/^\uFEFF/, "");
  if (/<\/(?:content|parameter)>|<\/｜｜DSML｜｜ parameter>/u.test(source)) {
    return {
      valid: false,
      message:
        "Generated output contains an unfinished model transport marker.",
    };
  }
  const isNodeConfig = /\.config\.js$/i.test(filePath) ||
    /\/(?:\.eslintrc|\.babelrc)\.js$/i.test(filePath) ||
    /^(?:\.eslintrc|\.babelrc)\.js$/i.test(filePath);
  if (
    packageType === "module" &&
    isNodeConfig &&
    /\bmodule\.exports\b|\bexports\s*\./.test(source)
  ) {
    return {
      valid: false,
      message:
        'package.json sets "type": "module", but this .js file uses CommonJS exports. Use ESM export default or rename it to .cjs.',
    };
  }
  if (
    /\.cjs$/i.test(filePath) &&
    /\bexport\s+default\b|\bimport\s+[^;]+\s+from\s+/.test(source)
  ) {
    return {
      valid: false,
      message: "A .cjs file must use CommonJS syntax, not ESM import/export.",
    };
  }
  if (
    /\.mjs$/i.test(filePath) &&
    /\bmodule\.exports\b|\bexports\s*\./.test(source)
  ) {
    return {
      valid: false,
      message:
        "An .mjs file must use ESM exports, not CommonJS module.exports.",
    };
  }
  if (/\.json$/i.test(filePath)) {
    try {
      JSON.parse(source);
      return { valid: true, message: "Valid JSON syntax." };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { valid: false, message: "Invalid JSON: " + detail.slice(0, 300) };
    }
  }
  if (!/\.css$/i.test(filePath)) {
    return {
      valid: true,
      message:
        "No local structural parser is configured for this file type; deferred to the project build.",
    };
  }

  const stack: { token: string; index: number }[] = [];
  let quote = "";
  let inComment = false;
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === "/" && next === "*") {
      inComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "{" || ch === "(" || ch === "[") {
      stack.push({ token: ch, index: i });
      continue;
    }
    if (ch === "}" || ch === ")" || ch === "]") {
      const expected = ch === "}" ? "{" : ch === ")" ? "(" : "[";
      const open = stack.pop();
      if (!open || open.token !== expected) {
        return {
          valid: false,
          message: 'Unexpected closing delimiter "' + ch + '" at character ' +
            i + ".",
        };
      }
    }
  }
  if (inComment) return { valid: false, message: "Unterminated CSS comment." };
  if (quote) return { valid: false, message: "Unterminated CSS string." };
  if (stack.length) {
    const open = stack[stack.length - 1];
    return {
      valid: false,
      message: 'Unclosed "' + open.token + '" delimiter at character ' +
        open.index + ".",
    };
  }
  const trimmed = source.trimEnd();
  if (trimmed.endsWith(":") || trimmed.endsWith(",")) {
    return {
      valid: false,
      message: "The stylesheet ends with an incomplete declaration or list.",
    };
  }
  return {
    valid: true,
    message: "CSS delimiters, comments and strings are structurally complete.",
  };
}
