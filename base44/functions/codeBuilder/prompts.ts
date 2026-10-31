// Short prompts for the Code builder. Each AI call does exactly one job.
// Tuned for Lovable-quality output: complete, functional, production-grade apps
// generated in one pass — real handlers, no placeholders, no TODOs.

export const isStaticProject = (p: any) => !p.build_command || /static/i.test(p.framework || '');

const STATIC_RULES = 'Plain HTML, CSS and JS (no npm, no build step). Load Tailwind with <script src="https://cdn.tailwindcss.com"></script>. Use relative paths between files. Vanilla JS only — no imports/exports, no JSX.';
const appRules = (p: any) => `${p.framework}. Builds with "${p.build_command}" into "${p.output_dir}". package.json lists every dependency with pinned versions. Tailwind CSS v3 with postcss and autoprefixer. Vite config with the React plugin. All imports use relative paths or the project root.`;

const QUALITY_RULES = `Quality bar — non-negotiable:
- Complete, fully functional files. Real event handlers, real state, real data flow. No placeholders, no TODOs, no "// implement later", no stubbed functions, no commented-out code.
- The app must work end-to-end the moment it deploys. Every button does something, every form submits, every route renders real content.
- Production-grade visual design: modern layout, refined typography (Inter or system stack), a tasteful cohesive palette (3-4 colors), generous spacing, smooth transitions and micro-interactions, hover/focus/active states, fully responsive from 360px to 1440px, accessible (semantic HTML, ARIA where needed, keyboard-navigable).
- Preserve the established product identity, design system, architecture, data contracts and existing working behaviour.
- The main page must be striking and polished — never a generic template. Use gradients, subtle shadows, rounded corners, and thoughtful hierarchy.
- No external image hotlinks that may break; use inline SVG, gradients, or https://picsum.photos/seed/<id>/<w>/<h> for placeholders.
- No build errors: every import resolves, every component is exported and imported correctly, JSX is valid, braces match.`;

// New project: decide what to build and which files to write.
export function planPrompt(message: string, connectorContext = '') {
  return `You plan a website or web app that will be deployed automatically from GitHub.
${connectorContext ? `${connectorContext}\n` : ''}Request: "${message}"

If this is not a build request (greeting, question, or chat), reply with JSON {"is_build_request": false, "reply": "short friendly answer that asks what to build"}.

Otherwise pick the simplest stack that fully satisfies the request — do not over-engineer:
- Static site (landing page, portfolio, one-pager, marketing page, simple tool): framework "Static HTML/CSS/JS", build_command "", output_dir "".
- Interactive app (dashboard, multi-page app, tool with state, CRUD interface): framework "React + Vite + Tailwind", build_command "npm run build", output_dir "dist".

Reply with JSON:
{"is_build_request": true, "project_name": "...", "repo_name": "lowercase-hyphens", "framework": "...", "build_command": "...", "output_dir": "...", "files": [{"path": "index.html", "purpose": "what this file does"}], "summary": "One sentence to the user: I'll build..."}
Max 12 files. No lockfiles (package-lock.json, yarn.lock). React apps always include package.json, index.html, vite.config.js, tailwind.config.js, postcss.config.js, src/main.jsx, src/index.css and every component/page. Static sites use a few excellent files — prefer 3-5 polished files over 10 mediocre ones. Plan every file the app needs to be complete and functional.`;
}

// Existing project: decide which files to change.
export function taskPlanPrompt(project: any, paths: string[], message: string, history: string, connectorContext = '', botSuffix = '') {
  const architecture = project.architecture?.summary ? `\nKnown application architecture (verified from repository files):\n${JSON.stringify(project.architecture).slice(0, 9000)}\n` : '';
  return `You update the ${project.framework || 'static'} project "${project.title}".
${connectorContext ? `${connectorContext}\n` : ''}${architecture}Files in the repo: ${paths.join(', ') || 'none'}
${history ? `Project conversation context:\n${history}\n` : ''}User: "${message}"

If the user only asks a question or chats (no code change needed), reply with JSON {"task_type": "answer", "reply": "short answer", "impacted_files": []}.

Otherwise reply with JSON:
{"task_type": "modify", "reply": "1-2 sentences to the user", "summary": "short plan", "impacted_files": [{"path": "...", "action": "create" or "modify" or "delete", "summary": "what to change"}]}
task_type is one of build, modify, fix, feature. List ONLY files that must change — if a file works and the request doesn't touch it, do NOT list it. Never use action "delete" unless the user explicitly asks to remove a file. Max 10 files, each under ~500 lines. Prefer fewer, complete files over many partial ones.${botSuffix ? `\n\n${botSuffix}` : ''}`;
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
  const architecture = project.architecture?.summary ? `Verified project architecture:\n${JSON.stringify(project.architecture).slice(0, 9000)}\n` : '';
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
${connectorContext ? `${connectorContext}\n` : ''}${architecture}Stack: ${isStaticProject(project) ? STATIC_RULES : appRules(project)}
Request: "${instruction}"
This file: ${target.summary || '-'}
${others ? `Other files in this change:\n${others}\n` : ''}All project files: ${allPaths.join(', ')}
${ctx ? `\nAlready written in this change:\n${ctx}\n` : ''}${current !== null ? `\nCurrent ${target.path}:\n${current}\n` : ''}
${QUALITY_RULES}
Anti-regression: if modifying an existing file, keep ALL working code and change only what the request requires. Match names and imports with the other files exactly.
Output only the complete file content, no markdown fences, no commentary.`;
}

// Writes ALL files for a task in one call — the fast path.
// Returns JSON { files: [{path, content}] }.
export function implementAllPrompt({ project, targets, allPaths, currentFiles, instruction, connectorContext = '', botSuffix = '' }: {
  project: any;
  targets: { path: string; summary?: string }[];
  allPaths: string[];
  currentFiles: { path: string; content: string }[];
  instruction: string;
  connectorContext?: string;
  botSuffix?: string;
}) {
  const architecture = project.architecture?.summary ? `\nVerified project architecture:\n${JSON.stringify(project.architecture).slice(0, 9000)}\n` : '';
  const fileList = targets.map((t) => `- ${t.path}: ${t.summary || ''}`).join('\n');
  const current = currentFiles.length
    ? `\nExisting files in the repo (keep what still works, modify only what needs changing):\n${currentFiles.map((f) => `--- ${f.path} ---\n${f.content.slice(0, 5000)}`).join('\n\n')}\n`
    : '';
  return `Write every file for the project "${project.title}".
${connectorContext ? `${connectorContext}\n` : ''}${architecture}Stack: ${isStaticProject(project) ? STATIC_RULES : appRules(project)}
Request: "${instruction}"
Files to write (create or replace):
${fileList}
All project files: ${allPaths.join(', ')}
${current}
${QUALITY_RULES}

File rules:
- React apps: include package.json with all dependencies and pinned versions, index.html, vite.config.js (with @vitejs/plugin-react), tailwind.config.js (content scans ./index.html and ./src/**/*), postcss.config.js (tailwindcss + autoprefixer), src/main.jsx, src/index.css (with @tailwind base/components/utilities), and every component/page used.
- Static sites: plain HTML/CSS/JS, Tailwind via CDN script, relative paths, vanilla JS (no modules).
- Anti-regression: for files marked "modify", keep ALL existing working code and change only what the request requires. Do not rewrite, restructure, or remove code that still works. Only delete a file if the user explicitly asked.
- Every file's content must be the COMPLETE file, not a summary or excerpt. No markdown fences inside content.

Reply with JSON: {"files": [{"path": "index.html", "content": "full file content"}]}${botSuffix ? `\n\n${botSuffix}` : ''}`;
}

// Code mode: just write the code.
export function codeModePrompt(message: string, files: { path: string; content: string }[], connectorContext = '') {
  const current = files.length
    ? `Current files:\n${files.map((f) => `--- ${f.path} ---\n${f.content}`).join('\n\n')}\n\n`
    : '';
  return `${current}${connectorContext ? `${connectorContext}\n` : ''}Write code for: "${message}"

- Web code is HTML, CSS and JS. Load Tailwind with <script src="https://cdn.tailwindcss.com"></script>. Vanilla JS only.
- Complete, working files. No placeholders, no TODOs.
- ${QUALITY_RULES}
- Return only the files you create or change.

Reply with JSON: {"reply": "one short sentence, max 12 words", "files": [{"path": "index.html", "content": "..."}]}`;
}