import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Code2, Search } from "lucide-react";

export const CODE_LANGUAGES = [
  { id: "auto", label: "Auto detect", extension: "", preview: false },
  { id: "html", label: "HTML", extension: "html", preview: true },
  { id: "css", label: "CSS", extension: "css", preview: true },
  { id: "javascript", label: "JavaScript", extension: "js", preview: true },
  { id: "typescript", label: "TypeScript", extension: "ts", preview: false },
  { id: "python", label: "Python", extension: "py" },
  { id: "java", label: "Java", extension: "java" },
  { id: "csharp", label: "C#", extension: "cs" },
  { id: "cpp", label: "C++", extension: "cpp" },
  { id: "c", label: "C", extension: "c" },
  { id: "go", label: "Go", extension: "go" },
  { id: "rust", label: "Rust", extension: "rs" },
  { id: "php", label: "PHP", extension: "php" },
  { id: "ruby", label: "Ruby", extension: "rb" },
  { id: "swift", label: "Swift", extension: "swift" },
  { id: "kotlin", label: "Kotlin", extension: "kt" },
  { id: "sql", label: "SQL", extension: "sql" },
  { id: "shell", label: "Shell", extension: "sh" },
  { id: "json", label: "JSON", extension: "json" },
  { id: "yaml", label: "YAML", extension: "yaml" },
  { id: "markdown", label: "Markdown", extension: "md" },
  { id: "jsx", label: "React JSX", extension: "jsx" },
  { id: "tsx", label: "React TSX", extension: "tsx" },
  { id: "vue", label: "Vue", extension: "vue" },
  { id: "svelte", label: "Svelte", extension: "svelte" },
  { id: "astro", label: "Astro", extension: "astro" },
  { id: "dart", label: "Dart", extension: "dart" },
  { id: "scala", label: "Scala", extension: "scala" },
  { id: "r", label: "R", extension: "r" },
  { id: "lua", label: "Lua", extension: "lua" },
  { id: "perl", label: "Perl", extension: "pl" },
  { id: "objective-c", label: "Objective-C", extension: "m" },
  { id: "fsharp", label: "F#", extension: "fs" },
  { id: "elixir", label: "Elixir", extension: "ex" },
  { id: "erlang", label: "Erlang", extension: "erl" },
  { id: "clojure", label: "Clojure", extension: "clj" },
  { id: "haskell", label: "Haskell", extension: "hs" },
  { id: "ocaml", label: "OCaml", extension: "ml" },
  { id: "julia", label: "Julia", extension: "jl" },
  { id: "matlab", label: "MATLAB", extension: "m" },
  { id: "groovy", label: "Groovy", extension: "groovy" },
  { id: "powershell", label: "PowerShell", extension: "ps1" },
  { id: "bat", label: "Windows Batch", extension: "bat" },
  { id: "solidity", label: "Solidity", extension: "sol" },
  { id: "vyper", label: "Vyper", extension: "vy" },
  { id: "move", label: "Move", extension: "move" },
  { id: "cairo", label: "Cairo", extension: "cairo" },
  { id: "graphql", label: "GraphQL", extension: "graphql" },
  { id: "protobuf", label: "Protocol Buffers", extension: "proto" },
  { id: "dockerfile", label: "Dockerfile", extension: "Dockerfile" },
  { id: "terraform", label: "Terraform / HCL", extension: "tf" },
  { id: "nix", label: "Nix", extension: "nix" },
  { id: "toml", label: "TOML", extension: "toml" },
  { id: "ini", label: "INI", extension: "ini" },
  { id: "xml", label: "XML", extension: "xml" },
  { id: "xsl", label: "XSLT", extension: "xsl" },
  { id: "ansible-yaml", label: "Ansible YAML", extension: "yml" },
  { id: "scss", label: "SCSS / Sass", extension: "scss" },
  { id: "less", label: "Less", extension: "less" },
  { id: "stylus", label: "Stylus", extension: "styl" },
  { id: "pug", label: "Pug", extension: "pug" },
  { id: "handlebars", label: "Handlebars", extension: "hbs" },
  { id: "liquid", label: "Liquid", extension: "liquid" },
  { id: "twig", label: "Twig", extension: "twig" },
  { id: "jinja", label: "Jinja", extension: "jinja" },
  { id: "ejs", label: "EJS", extension: "ejs" },
  { id: "mdx", label: "MDX", extension: "mdx" },
  { id: "latex", label: "LaTeX", extension: "tex" },
  { id: "bibtex", label: "BibTeX", extension: "bib" },
  { id: "restructuredtext", label: "reStructuredText", extension: "rst" },
  { id: "asciidoc", label: "AsciiDoc", extension: "adoc" },
  { id: "org", label: "Org", extension: "org" },
  { id: "csv", label: "CSV", extension: "csv" },
  { id: "tsv", label: "TSV", extension: "tsv" },
  { id: "json5", label: "JSON5", extension: "json5" },
  { id: "jsonc", label: "JSON with Comments", extension: "jsonc" },
  { id: "jsonl", label: "JSON Lines", extension: "jsonl" },
  { id: "postgresql", label: "PostgreSQL / PLpgSQL", extension: "sql" },
  { id: "mysql", label: "MySQL", extension: "sql" },
  { id: "plsql", label: "Oracle PL/SQL", extension: "sql" },
  { id: "tsql", label: "Microsoft T-SQL", extension: "sql" },
  { id: "prisma", label: "Prisma", extension: "prisma" },
  { id: "cypher", label: "Cypher", extension: "cypher" },
  { id: "sparql", label: "SPARQL", extension: "rq" },
  { id: "nginx", label: "Nginx", extension: "conf" },
  { id: "apache", label: "Apache", extension: "conf" },
  { id: "makefile", label: "Makefile", extension: "Makefile" },
  { id: "cmake", label: "CMake", extension: "cmake" },
  { id: "gradle", label: "Gradle", extension: "gradle" },
  { id: "maven-groovy", label: "Maven / Groovy", extension: "groovy" },
  { id: "bazel", label: "Bazel", extension: "bzl" },
  { id: "verilog", label: "Verilog", extension: "v" },
  { id: "systemverilog", label: "SystemVerilog", extension: "sv" },
  { id: "vhdl", label: "VHDL", extension: "vhd" },
  { id: "tcl", label: "Tcl", extension: "tcl" },
  { id: "glsl", label: "GLSL", extension: "glsl" },
  { id: "hlsl", label: "HLSL", extension: "hlsl" },
  { id: "wgsl", label: "WGSL", extension: "wgsl" },
  { id: "cuda", label: "CUDA", extension: "cu" },
  { id: "opencl", label: "OpenCL", extension: "cl" },
  { id: "assembly", label: "Assembly", extension: "asm" },
  { id: "wasm", label: "WebAssembly Text", extension: "wat" },
  { id: "zig", label: "Zig", extension: "zig" },
  { id: "nim", label: "Nim", extension: "nim" },
  { id: "crystal", label: "Crystal", extension: "cr" },
  { id: "fortran", label: "Fortran", extension: "f90" },
  { id: "cobol", label: "COBOL", extension: "cob" },
  { id: "ada", label: "Ada", extension: "adb" },
  { id: "prolog", label: "Prolog", extension: "pl" },
  { id: "scheme", label: "Scheme", extension: "scm" },
  { id: "lisp", label: "Common Lisp", extension: "lisp" },
  { id: "racket", label: "Racket", extension: "rkt" },
  { id: "forth", label: "Forth", extension: "fs" },
  { id: "smalltalk", label: "Smalltalk", extension: "st" },
  { id: "processing", label: "Processing", extension: "pde" },
  { id: "arduino", label: "Arduino", extension: "ino" },
  { id: "openscad", label: "OpenSCAD", extension: "scad" },
  { id: "graphql-sdl", label: "GraphQL SDL", extension: "graphql" },
  { id: "mermaid", label: "Mermaid", extension: "mmd" },
  { id: "plantuml", label: "PlantUML", extension: "puml" },
  { id: "dot", label: "Graphviz DOT", extension: "dot" },
  { id: "diff", label: "Diff / Patch", extension: "diff" },
  { id: "regex", label: "Regular Expressions", extension: "regex" },
  { id: "plaintext", label: "Plain Text", extension: "txt" },
  { id: "coffee", label: "CoffeeScript", extension: "coffee" },
  { id: "elm", label: "Elm", extension: "elm" },
  { id: "purescript", label: "PureScript", extension: "purs" },
  { id: "reason", label: "ReasonML", extension: "re" },
  { id: "rescript", label: "ReScript", extension: "res" },
  { id: "pascal", label: "Pascal", extension: "pas" },
  { id: "delphi", label: "Delphi", extension: "pas" },
  { id: "d", label: "D", extension: "d" },
  { id: "abap", label: "ABAP", extension: "abap" },
  { id: "apex", label: "Salesforce Apex", extension: "cls" },
  { id: "vb", label: "Visual Basic .NET", extension: "vb" },
  { id: "raku", label: "Raku", extension: "raku" },
  { id: "awk", label: "AWK", extension: "awk" },
  { id: "fish", label: "Fish Shell", extension: "fish" },
  { id: "csh", label: "C Shell", extension: "csh" },
  { id: "qsharp", label: "Q#", extension: "qs" },
  { id: "yul", label: "Yul", extension: "yul" },
  { id: "hack", label: "Hack", extension: "hack" },
  { id: "cython", label: "Cython", extension: "pyx" },
  { id: "sml", label: "Standard ML", extension: "sml" },
  { id: "cue", label: "CUE", extension: "cue" },
  { id: "dhall", label: "Dhall", extension: "dhall" },
  { id: "jsonnet", label: "Jsonnet", extension: "jsonnet" },
  { id: "bicep", label: "Azure Bicep", extension: "bicep" },
  { id: "rpg", label: "RPGLE", extension: "rpgle" },
  { id: "pl1", label: "PL/I", extension: "pli" },
  { id: "sas", label: "SAS", extension: "sas" },
  { id: "stata", label: "Stata", extension: "do" },
  { id: "spss", label: "SPSS", extension: "sps" },
  { id: "q", label: "KDB+ / q", extension: "q" },
  { id: "k", label: "K", extension: "k" },
  { id: "vlang", label: "V", extension: "v" },
  { id: "odin", label: "Odin", extension: "odin" },
  { id: "pony", label: "Pony", extension: "pony" },
  { id: "gleam", label: "Gleam", extension: "gleam" },
  { id: "roc", label: "Roc", extension: "roc" },
  { id: "grain", label: "Grain", extension: "gr" },
  { id: "haxe", label: "Haxe", extension: "hx" },
  { id: "actionscript", label: "ActionScript", extension: "as" },
  { id: "livescript", label: "LiveScript", extension: "ls" },
  { id: "pike", label: "Pike", extension: "pike" },
  { id: "j", label: "J", extension: "ijs" },
  { id: "modula2", label: "Modula-2", extension: "mod" },
];

const POPULAR = ["auto", "html", "css", "javascript", "typescript", "python", "java", "csharp", "cpp", "go", "rust", "php", "ruby", "swift", "kotlin", "sql", "shell", "json", "yaml", "markdown", "solidity"];
const POPULAR_RANK = new Map(POPULAR.map((id, index) => [id, index]));
const SORTED_LANGUAGES = [...CODE_LANGUAGES].sort((a, b) => {
  const aRank = POPULAR_RANK.has(a.id) ? POPULAR_RANK.get(a.id) : Number.MAX_SAFE_INTEGER;
  const bRank = POPULAR_RANK.has(b.id) ? POPULAR_RANK.get(b.id) : Number.MAX_SAFE_INTEGER;
  return aRank - bRank || CODE_LANGUAGES.indexOf(a) - CODE_LANGUAGES.indexOf(b);
});

export default function CodeLanguagePicker({ value = "auto", onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  const selected = CODE_LANGUAGES.find((item) => item.id === value) || CODE_LANGUAGES[0];
  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? SORTED_LANGUAGES.filter((item) => item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)) : SORTED_LANGUAGES;
  }, [search]);
  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (event.key === "Escape") setOpen(false);
      if (event.type === "pointerdown" && rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    searchRef.current?.focus();
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const choose = (item) => {
    if (item.id !== value) onChange?.(item.id);
    setOpen(false);
    setSearch("");
  };
  return (
    <div className="relative shrink-0" ref={rootRef}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((current) => !current)} className="hudby-surface-2 hudby-border flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[11.5px] font-medium hudby-text transition-colors hover:bg-white/[0.05]">
        <Code2 size={13} className="hudby-muted" /><span>{selected.label}</span><ChevronDown size={12} className="hudby-muted" />
      </button>
      {open && (
        <div className="hudby-surface hudby-border absolute left-0 top-full z-[100] mt-2 w-[290px] overflow-hidden rounded-xl border shadow-2xl" style={{ boxShadow: "0 18px 55px rgba(0,0,0,.42)" }}>
          <div className="hudby-border border-b p-2.5">
            <div className="relative">
              <Search size={13} className="hudby-muted pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search languages..." className="hudby-input h-8 w-full rounded-lg pl-8 pr-3 text-[12px]" />
            </div>
          </div>
          <div className="hudby-scroll max-h-[340px] overflow-y-auto p-1.5" role="listbox" aria-label="Code languages">
            {!search && <div className="hudby-muted px-2 pb-1 pt-1 text-[9px] font-semibold uppercase tracking-[.13em]">Popular</div>}
            {results.map((item,index) => (
              <div key={item.id}>
                {!search && index === POPULAR.length && <div className="hudby-muted px-2 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[.13em]">All languages</div>}
                <button type="button" role="option" aria-selected={item.id === value} onClick={() => choose(item)} className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[11.5px] transition-colors hover:bg-white/[0.06]" style={{ color: item.id === value ? "var(--hudby-text-bright,#fff)" : "var(--hudby-text-secondary,#aaa)" }}>
                  <span>{item.label}</span>{item.id === value && <Check size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
                </button>
              </div>
            ))}
            {!results.length && <p className="hudby-muted px-3 py-5 text-center text-[11px]">No languages found.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
