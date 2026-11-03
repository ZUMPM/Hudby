import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api.js";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import JsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
import CssWorker from "monaco-editor/esm/vs/language/css/css.worker?worker";
import HtmlWorker from "monaco-editor/esm/vs/language/html/html.worker?worker";
import TsWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution";
import "monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution";
import "monaco-editor/esm/vs/language/json/monaco.contribution";
import "monaco-editor/esm/vs/language/css/monaco.contribution";
import "monaco-editor/esm/vs/language/html/monaco.contribution";
import "monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution";
import "monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution";
import "monaco-editor/esm/vs/basic-languages/python/python.contribution";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution";
import "monaco-editor/esm/vs/editor/editor.main.css";

const workerByLabel = {
  json: JsonWorker,
  css: CssWorker,
  scss: CssWorker,
  less: CssWorker,
  html: HtmlWorker,
  handlebars: HtmlWorker,
  razor: HtmlWorker,
  typescript: TsWorker,
  javascript: TsWorker,
};

if (typeof self !== "undefined") {
  self.MonacoEnvironment = {
    getWorker(_workerId, label) {
      const WorkerClass = workerByLabel[label] || EditorWorker;
      return new WorkerClass();
    },
  };
}

function languageForPath(path) {
  const extension = String(path || "").split(".").pop().toLowerCase();
  const languages = {
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    ts: "typescript",
    tsx: "typescript",
    mts: "typescript",
    cts: "typescript",
    json: "json",
    jsonc: "json",
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    less: "less",
    md: "markdown",
    mdx: "markdown",
    yaml: "yaml",
    yml: "yaml",
    py: "python",
    sql: "sql",
    xml: "xml",
    svg: "xml",
    sh: "shell",
    bash: "shell",
    toml: "ini",
  };
  return languages[extension] || "plaintext";
}

export default function MonacoCodeEditor({ file, readOnly, onChange, onSave }) {
  const containerRef = useRef(null);
  const editorRef = useRef(null);
  const changeRef = useRef(onChange);
  const saveRef = useRef(onSave);

  useEffect(() => { changeRef.current = onChange; }, [onChange]);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);

  useEffect(() => {
    if (!containerRef.current || !file) return undefined;
    const editor = monaco.editor.create(containerRef.current, {
      value: file.content || "",
      language: languageForPath(file.path),
      theme: "vs-dark",
      automaticLayout: true,
      readOnly: Boolean(readOnly),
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
    });
    editorRef.current = editor;
    const changeSubscription = editor.onDidChangeModelContent(() => {
      changeRef.current?.(file.path, editor.getValue());
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current?.());
    return () => {
      changeSubscription.dispose();
      editor.dispose();
      editorRef.current = null;
    };
  }, [file?.path]);

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly: Boolean(readOnly) });
  }, [readOnly]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
}
