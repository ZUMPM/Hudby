import { useEffect, useRef, useState } from "react";
import Editor, { loader } from "@monaco-editor/react";

loader.config({ paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.57.0/min/vs" } });

const editorOptions = {
  automaticLayout: true,
  fontSize: 13,
  fontFamily: "JetBrains Mono, SFMono-Regular, Menlo, monospace",
  lineHeight: 21,
  tabSize: 2,
  insertSpaces: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  wordWrap: "on",
  renderWhitespace: "selection",
  renderLineHighlight: "all",
  smoothScrolling: true,
  cursorBlinking: "smooth",
  padding: { top: 14, bottom: 14 },
  bracketPairColorization: { enabled: true },
  guides: { indentation: true, bracketPairs: true },
  stickyScroll: { enabled: true },
  formatOnPaste: true,
  formatOnType: true,
  overviewRulerBorder: false,
  scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
};

function languageForPath(path) {
  const extension = String(path || "").split(".").pop().toLowerCase();
  const languages = {
    js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
    ts: "typescript", tsx: "typescript", mts: "typescript", cts: "typescript",
    json: "json", jsonc: "json", json5: "json", html: "html", htm: "html",
    css: "css", scss: "scss", sass: "scss", less: "less", md: "markdown", mdx: "markdown",
    yaml: "yaml", yml: "yaml", py: "python", pyw: "python", sql: "sql", xml: "xml",
    svg: "xml", sh: "shell", bash: "shell", zsh: "shell", ps1: "powershell", bat: "bat",
    java: "java", cs: "csharp", cpp: "cpp", cc: "cpp", c: "c", h: "cpp", go: "go", rs: "rust",
    php: "php", rb: "ruby", swift: "swift", kt: "kotlin", kts: "kotlin", dart: "dart",
    r: "r", lua: "lua", pl: "perl", pm: "perl", m: "objective-c", mm: "objective-c",
    scala: "scala", groovy: "groovy", hs: "haskell", ex: "elixir", exs: "elixir",
    erl: "erlang", clj: "clojure", fs: "fsharp", fsx: "fsharp", jl: "julia",
    sol: "sol", vy: "python", graphql: "graphql", gql: "graphql", proto: "protobuf",
    dockerfile: "dockerfile", tf: "hcl", hcl: "hcl", nix: "nix", toml: "ini",
    ini: "ini", xml: "xml", xsl: "xml", pug: "pug", hbs: "handlebars", ejs: "html",
    vue: "html", svelte: "html", astro: "html", tex: "latex", bib: "plaintext",
    csv: "plaintext", tsv: "plaintext", diff: "diff", mmd: "markdown",
    coffee: "coffeescript", pas: "pascal", vb: "vb", awk: "plaintext", fish: "shell", csh: "shell",
    yul: "sol", hack: "php", pyx: "python", jsonnet: "json", bicep: "hcl", as: "javascript",
    ls: "javascript", q: "plaintext", k: "plaintext", v: "verilog", qs: "plaintext",
    purs: "plaintext", re: "plaintext", res: "typescript", d: "plaintext", abap: "plaintext",
    raku: "plaintext", sml: "plaintext", cue: "yaml", dhall: "plaintext", rpgle: "plaintext",
    pli: "plaintext", sas: "plaintext", do: "plaintext", sps: "plaintext", odin: "plaintext",
    pony: "plaintext", gleam: "plaintext", roc: "plaintext", gr: "plaintext", hx: "plaintext",
    pike: "plaintext", ijs: "plaintext", mod: "plaintext", elm: "plaintext", cls: "plaintext",
  };
  return languages[extension] || "plaintext";
}

export default function MonacoCodeEditor({ file, readOnly, onChange, onSave }) {
  const saveRef = useRef(onSave);
  const [loadError, setLoadError] = useState("");
  useEffect(() => { saveRef.current = onSave; }, [onSave]);

  useEffect(() => {
    let active = true;
    loader.init().catch((error) => {
      if (active) setLoadError(error?.message || "Monaco could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  const handleMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current?.());
  };

  if (loadError) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-[11px] text-amber-300">
          Monaco could not load. The basic editor is available instead.
        </div>
        <textarea
          value={file.content || ""}
          onChange={(event) => onChange?.(file.path, event.target.value)}
          readOnly={Boolean(readOnly)}
          spellCheck={false}
          className="h-full min-h-0 w-full resize-none bg-[#0b0d14] p-4 font-mono text-[13px] leading-6 text-zinc-200 outline-none"
        />
      </div>
    );
  }

  return (
    <Editor
      height="100%"
      width="100%"
      path={file.path}
      language={languageForPath(file.path)}
      theme="vs-dark"
      value={file.content || ""}
      onChange={(value) => onChange?.(file.path, value ?? "")}
      onMount={handleMount}
      loading={<div className="hudby-muted flex h-full items-center justify-center gap-2 text-[12px]">Loading Monaco editor...</div>}
      options={{ ...editorOptions, readOnly: Boolean(readOnly) }}
    />
  );
}
