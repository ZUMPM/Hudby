// Short prompts for the Code builder. Each AI call does exactly one job.

export const isStaticProject = (p: any) => !p.build_command || /static/i.test(p.framework || '');

const STATIC_RULES = 'Plain HTML, CSS and JS (no npm, no build step). Load Tailwind with <script src="https://cdn.tailwindcss.com"></script>. Use relative paths between files.';
const appRules = (p: any) => `${p.framework}. Builds with "${p.build_command}" into "${p.output_dir}". package.json lists every dependency. Tailwind CSS v3 with postcss and autoprefixer.`;

// New project: decide what to build and which files to write.
export function planPrompt(message: string, connectorContext = '') {
  return `You plan a website or web app that will be deployed on Netlify.
${connectorContext ? `${connectorContext}\n` : ''}Request: "${message}"

If this is not a build request (greeting or question), reply with JSON {"is_build_request": false, "reply": "short answer that asks what to build"}.

Otherwise pick the simplest stack that fits:
- Static site (landing page, portfolio, one-pager): framework "Static HTML/CSS/JS", build_command "", output_dir "".
- Interactive app (dashboard, tool, multi-page app): framework "React + Vite + Tailwind", build_command "npm run build", output_dir "dist".

Reply with JSON:
{"is_build_request": true, "project_name": "...", "repo_name": "lowercase-hyphens", "framework": "...", "build_command": "...", "output_dir": "...", "files": [{"path": "index.html", "purpose": "what this file does"}], "summary": "One sentence to the user: I'll build..."}
Max 10 files. No lockfiles. React apps always include package.json, index.html, vite.config.js, tailwind.config.js, postcss.config.js, src/main.jsx and src/index.css. For static sites, make the index.html a striking, polished, animated page — prefer a few excellent files over many mediocre ones.`;
}

// Existing project: decide which files to change.
export function taskPlanPrompt(project: any, paths: string[], message: string, history: string, connectorContext = '', botSuffix = '') {
  return `You update the ${project.framework || 'static'} project "${project.title}".
${connectorContext ? `${connectorContext}\n` : ''}Files: ${paths.join(', ') || 'none'}
${history ? `Recent chat:\n${history}\n` : ''}User: "${message}"

If the user only asks a question or chats, reply with JSON {"task_type": "answer", "reply": "short answer", "impacted_files": []}.
Otherwise reply with JSON:
{"task_type": "modify", "reply": "1-2 sentences to the user", "summary": "short plan", "impacted_files": [{"path": "...", "action": "create" or "modify" or "delete", "summary": "what to change"}]}
task_type is one of build, modify, fix, feature. List ONLY files that must change — if a file works and the request doesn't touch it, do not list it. Never use action "delete" unless the user explicitly asks to remove a file. Max 8 files, each under ~400 lines.${botSuffix ? `\n\n${botSuffix}` : ''}`;
}

// Writes one file. Files already written in this change are included so names and imports match.
export function implementFilePrompt({ project, target, targets, allPaths, current, written, instruction, connectorContext = '' }: {
  project: any;
  target: { path: string; summary?: string };
  targets: { path: string; summary?: string }[];
  allPaths: string[];
  current: string | null;
  written: { path: string; content: string }[];
  instruction: string;
  connectorContext?: string;
}) {
  const others = targets.filter((t) => t.path !== target.path).map((t) => `- ${t.path}: ${t.summary || ''}`).join('\n');
  let budget = 24000;
  const ctx = written
    .map((f) => {
      const text = f.content.slice(0, 6000);
      budget -= text.length;
      return budget >= 0 ? `--- ${f.path} ---\n${text}` : '';
    })
    .filter(Boolean)
    .join('\n\n');

  return `Write the file ${target.path} for the project "${project.title}".
${connectorContext ? `${connectorContext}\n` : ''}Stack: ${isStaticProject(project) ? STATIC_RULES : appRules(project)}
Request: "${instruction}"
This file: ${target.summary || '-'}
${others ? `Other files in this change:\n${others}\n` : ''}All project files: ${allPaths.join(', ')}
${ctx ? `\nAlready written in this change:\n${ctx}\n` : ''}${current !== null ? `\nCurrent ${target.path}:\n${current}\n` : ''}
Write the complete, working file: real handlers, no placeholders. Keep what still applies, match names and imports with the other files, make it responsive and polished.
Output only the file content, no markdown fences.`;
}

// Writes ALL files for a task in one call — reuses the Code Index's single-call approach.
// Far faster and cheaper than one call per file. Returns JSON { files: [{path, content}] }.
export function implementAllPrompt({ project, targets, allPaths, currentFiles, instruction, connectorContext = '', botSuffix = '' }: {
  project: any;
  targets: { path: string; summary?: string }[];
  allPaths: string[];
  currentFiles: { path: string; content: string }[];
  instruction: string;
  connectorContext?: string;
  botSuffix?: string;
}) {
  const fileList = targets.map((t) => `- ${t.path}: ${t.summary || ''}`).join('\n');
  const current = currentFiles.length
    ? `\nExisting files in the repo (keep what still applies, modify what needs changing):\n${currentFiles.map((f) => `--- ${f.path} ---\n${f.content.slice(0, 5000)}`).join('\n\n')}\n`
    : '';
  return `Write every file for the project "${project.title}".
${connectorContext ? `${connectorContext}\n` : ''}Stack: ${isStaticProject(project) ? STATIC_RULES : appRules(project)}
Request: "${instruction}"
Files to write (create or replace):
${fileList}
All project files: ${allPaths.join(', ')}
${current}
Rules:
- Complete, working files. Real handlers and logic, no placeholders, no TODOs.
- Match names and imports across files. Make it responsive and polished.
- React apps: include package.json with all dependencies, index.html, vite.config.js, tailwind.config.js, postcss.config.js, src/main.jsx, src/index.css and every component.
- Static sites: plain HTML/CSS/JS, Tailwind via CDN, relative paths between files.
- Anti-regression: for files marked "modify", keep ALL existing working code and change only what the request requires. Do not rewrite, restructure, or remove code that still works. Only delete a file if the user explicitly asked.
- Frontend quality: production-grade design — modern layout, refined typography and a tasteful palette, smooth transitions and micro-interactions, hover/focus states, fully responsive across mobile and desktop, accessible. The index.html (or main page) must be striking and polished, never a generic template.

Reply with JSON: {"files": [{"path": "index.html", "content": "full file content"}]}
Each file's content must be the complete file, not a summary. No markdown fences inside content.${botSuffix ? `\n\n${botSuffix}` : ''}`;
}

// Code mode: just write the code.
export function codeModePrompt(message: string, files: { path: string; content: string }[], connectorContext = '') {
  const current = files.length
    ? `Current files:\n${files.map((f) => `--- ${f.path} ---\n${f.content}`).join('\n\n')}\n\n`
    : '';
  return `${current}${connectorContext ? `${connectorContext}\n` : ''}Write code for: "${message}"

- Web code is HTML, CSS and JS. Load Tailwind with <script src="https://cdn.tailwindcss.com"></script>.
- Complete, working files. No placeholders.
- Return only the files you create or change.

Reply with JSON: {"reply": "one short sentence, max 12 words", "files": [{"path": "index.html", "content": "..."}]}`;
}