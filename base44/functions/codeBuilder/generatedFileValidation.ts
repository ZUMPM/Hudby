/**
 * Remove only known model/transport terminators accidentally appended after
 * a complete generated file. Markers anywhere else are rejected by
 * validateGeneratedFile.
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
  // A truncated model response can leave an opening Markdown fence inside a
  // source file. Browsers may silently discard the entire stylesheet while the
  // preview still reports a successful compile, so reject it before checkpointing.
  if (
    /\.(?:css|scss|sass|less|html?|[cm]?[jt]sx?|vue|svelte)$/i.test(filePath) &&
    /^\s*```(?:[a-z0-9_+.-]+)?[ \t]*(?:\r?\n|$)/i.test(source)
  ) {
    return {
      valid: false,
      message:
        "Generated source contains an opening Markdown code fence. Return the complete file contents without Markdown fences.",
    };
  }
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
  // AI sometimes emits a stray opening angle bracket before a JSX tag
  // (for example: "<     <p>"). The browser esbuild preview rejects this, but
  // the previous server-side validator let TSX/JSX pass through unparsed.
  // Ignore comments and quoted/template strings to avoid flagging literal text.
  if (/\.(?:tsx|jsx)$/i.test(filePath)) {
    let quote = "";
    let escaped = false;
    let lineComment = false;
    let blockComment = false;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      const next = source[i + 1];
      if (lineComment) {
        if (ch === "\n") lineComment = false;
        continue;
      }
      if (blockComment) {
        if (ch === "*" && next === "/") {
          blockComment = false;
          i++;
        }
        continue;
      }
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === quote) quote = "";
        continue;
      }
      // This malformed JSX opening tag was observed in a real generated workspace:
      // {WEEKDAYID="calendar-weekdays" aria-hidden="true">.
      // The old duplicate-angle guard misses it, so reject the broken fragment
      // while outside strings/comments before checkpointing generated TSX.
      if (
        ch === "{" &&
        source.slice(i).startsWith(
          '{WEEKDAYID="calendar-weekdays" aria-hidden="true">',
        )
      ) {
        return {
          valid: false,
          message:
            "Malformed JSX: the weekday header opening tag was corrupted before its attributes.",
        };
      }
      if (ch === "/" && next === "/") {
        lineComment = true;
        i++;
        continue;
      }
      if (ch === "/" && next === "*") {
        blockComment = true;
        i++;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") {
        quote = ch;
        continue;
      }
      if (ch === "<") {
        let cursor = i + 1;
        while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
        if (
          source[cursor] === "<" && /[A-Za-z]/.test(source[cursor + 1] || "")
        ) {
          return {
            valid: false,
            message:
              "Malformed JSX: an extra opening angle bracket appears before a JSX tag at character " +
              i + ".",
          };
        }
      }
    }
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

export type LocalImportIssue = {
  importer: string;
  specifier: string;
  resolvedPath: string;
};

function normalizeLocalPath(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function localImportCandidates(importer: string, specifier: string): string[] {
  if (
    !specifier || specifier.startsWith("http:") ||
    specifier.startsWith("https:") || specifier.startsWith("data:") ||
    specifier.startsWith("node:")
  ) return [];
  let base = "";
  if (specifier.startsWith("@/")) base = "src/" + specifier.slice(2);
  else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    base = normalizeLocalPath(
      importer.slice(0, importer.lastIndexOf("/") + 1) + specifier,
    );
  } else if (specifier.startsWith("/")) {
    base = normalizeLocalPath(specifier.slice(1));
  } else return [];
  if (/[.]([a-z0-9]{1,8})$/i.test(base)) return [base];
  const importerExtension = importer.split(".").pop()?.toLowerCase() || "";
  const isTypeScriptImporter = ["ts", "tsx", "mts", "cts"].includes(
    importerExtension,
  );
  const isComponentImport =
    /(^|\/)(?:pages|components|views|screens)\//i.test(base) ||
    /(^|\/)[A-Z][^/]*$/.test(base);
  // Queue missing dependencies with extensions that match the importing
  // project's language and the imported module's likely role. In TSX projects,
  // Page/component modules should be TSX while lower-case utilities should
  // be TS.
  const sourceExtensions = isTypeScriptImporter
    ? isComponentImport
      ? [".tsx", ".ts", ".jsx", ".js"]
      : [".ts", ".tsx", ".js", ".jsx"]
    : isComponentImport
    ? [".jsx", ".js", ".tsx", ".ts"]
    : [".js", ".jsx", ".ts", ".tsx"];
  const extensions = [
    ...sourceExtensions,
    ".mjs",
    ".cjs",
    ".json",
    ".css",
    ".svg",
    ".png",
    ".webp",
    ".jpg",
    ".jpeg",
  ];
  return extensions.map((extension) => base + extension).concat(
    extensions.map((extension) => base + "/index" + extension),
    [base],
  );
}

/**
 * Check generated source imports against existing and newly generated project
 * files.
 */
export function validateLocalImports(
  files: { path: string; content: string }[],
  availablePaths: Iterable<string>,
): { valid: boolean; message: string; missing: LocalImportIssue[] } {
  const available = new Set(
    [...availablePaths].map((path) => normalizeLocalPath(String(path))),
  );
  const missing: LocalImportIssue[] = [];
  const seen = new Set<string>();
  function isWhitespace(value: string): boolean {
    return value === " " || value === "\n" || value === "\r" || value === "\t";
  }
  function isWordCharacter(value: string): boolean {
    if (!value) return false;
    const code = value.charCodeAt(0);
    return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) || value === "_" || value === "$";
  }
  function readSpecifier(
    source: string,
    startAt: number,
  ): { value: string; end: number } | null {
    let index = startAt;
    while (index < source.length && isWhitespace(source[index])) index++;
    if (source[index] === "(") {
      index++;
      while (index < source.length && isWhitespace(source[index])) index++;
    }
    const quote = source[index];
    if (quote !== '"' && quote !== "'") return null;
    const valueStart = index + 1;
    const valueEnd = source.indexOf(quote, valueStart);
    if (valueEnd < 0) return null;
    return { value: source.slice(valueStart, valueEnd), end: valueEnd + 1 };
  }
  function extractSpecifiers(source: string): string[] {
    const found: string[] = [];
    for (const keyword of ["from", "import", "require"]) {
      let cursor = 0;
      while (cursor < source.length) {
        const index = source.indexOf(keyword, cursor);
        if (index < 0) break;
        const before = index > 0 ? source[index - 1] : " ";
        const after = source[index + keyword.length] || " ";
        if (
          isWordCharacter(before) ||
          (keyword === "from" && isWordCharacter(after))
        ) {
          cursor = index + keyword.length;
          continue;
        }
        const parsed = readSpecifier(source, index + keyword.length);
        if (parsed) found.push(parsed.value);
        cursor = index + keyword.length;
      }
    }
    return found;
  }
  for (const file of files || []) {
    if (!/[.](?:[cm]?[jt]sx?|css)$/i.test(file.path)) continue;
    for (const specifier of extractSpecifiers(String(file.content || ""))) {
      const candidates = localImportCandidates(file.path, specifier);
      if (
        !candidates.length ||
        candidates.some((candidate) => available.has(candidate))
      ) continue;
      const issue = {
        importer: file.path,
        specifier,
        resolvedPath: candidates[0],
      };
      const key = issue.importer + "::" + issue.specifier;
      if (!seen.has(key)) {
        seen.add(key);
        missing.push(issue);
      }
    }
  }
  if (!missing.length) {
    return {
      valid: true,
      message: "All generated local imports resolve.",
      missing: [],
    };
  }
  const summary = missing.slice(0, 8).map((item) =>
    item.importer + " imports missing " + item.specifier + " (expected " +
    item.resolvedPath + ")"
  ).join("; ");
  return {
    valid: false,
    message: "Missing local project imports: " + summary,
    missing,
  };
}

/**
 * Reconcile pending import-repair targets created by older resolver versions.
 * Only unresolved imports can rename a pending target; existing/generated files
 * and explicit delete operations are left untouched.
 */
export type PendingImportTarget = {
  path: string;
  action?: string;
  [key: string]: unknown;
};

export function normalizePendingImportTargets(
  targets: PendingImportTarget[],
  missingImports: LocalImportIssue[],
): {
  targets: PendingImportTarget[];
  changed: boolean;
  replacements: Map<string, string>;
} {
  const replacementByBase = new Map<string, string>();
  for (const issue of missingImports || []) {
    const resolvedPath = issue.resolvedPath;
    const base = resolvedPath.replace(/\.(?:mjs|cjs|jsx|tsx|js|ts)$/i, "");
    if (base && !replacementByBase.has(base)) {
      replacementByBase.set(base, resolvedPath);
    }
  }

  const replacements = new Map<string, string>();
  const normalizedTargets = (targets || []).map((target) => {
    const path = typeof target?.path === "string" ? target.path.trim() : "";
    if (!path) {
      throw new Error("A pending import target is missing a file path.");
    }
    if (target.action === "delete") return { ...target, path };
    const base = path.replace(/\.(?:mjs|cjs|jsx|tsx|js|ts)$/i, "");
    const replacement = replacementByBase.get(base);
    if (!replacement || replacement === path) return target;
    replacements.set(path, replacement);
    return { ...target, path: replacement };
  });

  return {
    targets: normalizedTargets,
    changed: replacements.size > 0,
    replacements,
  };
}

/**
 * Verify generated npm dependencies exist before a project is published.
 * Registry outages are inconclusive; confirmed 404s and missing exact versions
 * are blocked so invented package names cannot break hosting builds.
 */
export async function validateNpmPackageManifest(content: string): Promise<{
  valid: boolean;
  message: string;
  invalid: Array<{ name: string; version: string; reason: string }>;
}> {
  let manifest: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(String(content || ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        valid: false,
        message: "package.json must contain a JSON object.",
        invalid: [],
      };
    }
    manifest = parsed as Record<string, unknown>;
  } catch {
    return {
      valid: false,
      message: "package.json is not valid JSON.",
      invalid: [],
    };
  }
  const entries: Array<[string, string]> = [];
  const sections = [
    manifest.dependencies,
    manifest.devDependencies,
    manifest.optionalDependencies,
    manifest.peerDependencies,
  ];
  for (const section of sections) {
    if (!section || typeof section !== "object" || Array.isArray(section)) {
      continue;
    }
    for (
      const [name, version] of Object.entries(
        section as Record<string, unknown>,
      )
    ) {
      if (
        typeof version !== "string" ||
        /^(?:file:|workspace:|link:|git\\+|git:|github:|https?:|npm:)/i.test(
          version,
        )
      ) continue;
      entries.push([name, version]);
      if (entries.length >= 32) break;
    }
    if (entries.length >= 32) break;
  }
  const checked = await Promise.all(entries.map(async ([name, version]) => {
    try {
      const response = await fetch(
        "https://registry.npmjs.org/" + encodeURIComponent(name),
        {
          headers: { Accept: "application/vnd.npm.install-v1+json" },
          signal: AbortSignal.timeout(4500),
        },
      );
      if (response.status === 404) {
        return {
          name,
          version,
          reason: "package is not published on the public npm registry",
        };
      }
      if (!response.ok) return null;
      const metadata = await response.json().catch(() => null) as {
        versions?: Record<string, unknown>;
      } | null;
      const pinned = version.trim().match(
        /^[~^=]?([0-9]+\\.[0-9]+\\.[0-9]+(?:-[0-9A-Za-z.-]+)?)/,
      );
      if (pinned && metadata?.versions && !metadata.versions[pinned[1]]) {
        return {
          name,
          version,
          reason: "the requested version is not published on npm",
        };
      }
      return null;
    } catch {
      return null;
    }
  }));
  const invalid = checked.filter((
    item,
  ): item is { name: string; version: string; reason: string } =>
    item !== null
  );
  if (!invalid.length) {
    return {
      valid: true,
      message: "All checked npm dependencies are published.",
      invalid: [],
    };
  }
  return {
    valid: false,
    message: "Generated package.json contains unavailable npm dependencies: " +
      invalid.map((item) => `${item.name}@${item.version} (${item.reason})`)
        .join(", "),
    invalid,
  };
}
