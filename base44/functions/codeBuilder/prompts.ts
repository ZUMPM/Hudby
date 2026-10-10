// Prompts + JSON schemas for the Code builder AI steps.
const fileList = { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, purpose: { type: 'string' } } } };

export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    is_build_request: { type: 'boolean' },
    reply: { type: 'string' },
    project_name: { type: 'string' },
    repo_name: { type: 'string' },
    framework: { type: 'string' },
    description: { type: 'string' },
    files: fileList,
    summary: { type: 'string' },
  },
};

export const ROUTER_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['update_code', 'retry', 'answer'] },
    reply: { type: 'string' },
    files: fileList,
  },
};

export const GEN_SCHEMA = {
  type: 'object',
  properties: {
    files: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } } } },
  },
};

export function planPrompt(message: string) {
  return `You are Echo AI, a senior web engineer who builds websites and deploys them for the user.

USER MESSAGE: "${message}"

First decide whether this is a request to build a website or web app (is_build_request).
Greetings, questions, or messages with no idea of what to build are NOT build requests: then set is_build_request=false, files=[], and write "reply" — a short friendly answer that asks what they'd like to build and offers 2-3 concrete ideas.
A short request like "a landing page for my bakery" IS enough to build: make sensible assumptions instead of asking questions.

For a build request, plan a STATIC website: pure HTML, CSS and vanilla JavaScript that runs directly in the browser (no npm, no bundler, no build step). Use Tailwind CSS via its CDN script (https://cdn.tailwindcss.com).

Return JSON with:
- is_build_request
- reply (only when not a build request)
- project_name: clean human-readable name
- repo_name: lowercase-hyphenated GitHub repo name, max 40 chars
- framework: "Static HTML/CSS/JS"
- description: one sentence describing the site
- files: every file needed, as {path, purpose} — always index.html, plus e.g. styles.css and script.js, plus extra pages if needed. Relative paths only, no leading slash. Max 8 files. Never package.json, config files, node_modules or build output.
- summary: 1-2 sentences written to the user ("I'll build…"), mentioning the key sections/features.`;
}

export function routerPrompt(project: any, message: string) {
  const history = (project.messages || [])
    .filter((m: any) => m.role !== 'progress')
    .slice(-10)
    .map((m: any) => `${String(m.role).toUpperCase()}: ${String(m.text || '').slice(0, 400)}`)
    .join('\n');
  const files = (project.files || []).map((f: any) => `${f.path} (${f.status === 'pushed' ? 'in repo' : 'not written yet'})`).join(', ');
  return `You are Echo AI, a friendly senior web engineer. You write websites, commit them to the user's GitHub, and deploy them on Netlify. You are chatting with the user about one of their projects.

PROJECT: ${project.title}
ORIGINAL REQUEST: ${project.description || '-'}
FRAMEWORK: ${project.framework || 'Static HTML/CSS/JS'}
STATUS: ${project.status}${project.error_message ? ` (last error: ${project.error_message})` : ''}
GITHUB REPOSITORY: ${project.repo_full_name || 'not created yet'}
NETLIFY: ${project.netlify_linked ? `linked, URL ${project.deployment_url || 'pending'}` : 'not linked yet'}
LIVE: ${project.status === 'deployed' ? 'yes' : 'no'}
FILES: ${files || 'none'}

RECENT CONVERSATION:
${history || '(none)'}

USER'S NEW MESSAGE: "${message}"

Choose ONE action:
- "update_code": the user wants something added, changed, removed, restyled or fixed on the site. List ONLY the files to create or modify as {path, purpose}, where purpose describes the change. Relative paths, max 6 files.
- "retry": the project is not live yet (it failed or never finished) and the user wants you to continue, fix it, try again or deploy, or they are confused about an error. Also use this for short replies like "what?", "ok", "go", "continue" while the project is not live.
- "answer": the user only asks a question or chats and nothing needs to change.

"reply" is written directly to the user ("you", never "the user"): 1-3 short sentences in plain language. If something failed, say briefly what went wrong and that you're fixing it now. Never ask the user to do something you can do yourself, and never call the request ambiguous: make a sensible assumption and act.`;
}

export function genPrompt(project: any, targets: any[], allPaths: string[], existing: { path: string; content: string }[], instruction: string) {
  const isStatic = /static/i.test(project.framework || '') || !project.build_command;
  const rules = isStatic
    ? `- Pure HTML5, CSS3 and vanilla JavaScript that works when opened directly in a browser: no npm packages, no imports from node_modules, no build step.
- Every HTML page includes <script src="https://cdn.tailwindcss.com"></script> and is styled with Tailwind classes.
- Link CSS/JS with relative paths that match the project's file paths exactly.`
    : `- Follow ${project.framework} conventions. package.json lists every dependency with working versions.
- The project must build with "${project.build_command}" and output to "${project.output_dir}".
- Use Tailwind CSS v3 (tailwindcss@3 with postcss and autoprefixer) when Tailwind is used.`;
  const current = existing.map((f) => `=== ${f.path} ===\n${f.content}`).join('\n\n');
  return `You are an expert web developer writing files for a ${project.framework || 'static'} website.

PROJECT: ${project.title}
ORIGINAL REQUEST: ${project.description || '-'}
CURRENT INSTRUCTION: ${instruction || project.description || '-'}
ALL FILES IN THE PROJECT: ${allPaths.join(', ')}

${current ? `CURRENT CONTENTS OF FILES ALREADY IN THE REPOSITORY:\n${current}\n` : ''}
WRITE THESE FILES NOW:
${targets.map((t) => `- ${t.path}: ${t.purpose || ''}`).join('\n')}

Rules:
${rules}
- Return the COMPLETE content of every listed file — never a stub, placeholder, or "rest unchanged" comment.
- When a file already exists, return the full updated file and keep everything that still applies.
- Keep references between files consistent (file paths, element ids, class names, function names).
- Production quality: responsive, accessible, polished spacing, colors and typography, realistic copy.
Return JSON {files: [{path, content}]} containing exactly the files listed above, using the same paths.`;
}