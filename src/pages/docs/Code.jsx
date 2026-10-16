import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import DocsFigure from "@/components/docs/DocsFigure";
import { CodeBuilderFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "modes", title: "Builder vs Code mode" },
  { id: "builder-flow", title: "The builder flow" },
  { id: "code-mode", title: "Code mode" },
  { id: "connections", title: "GitHub & hosting connections" },
  { id: "project-management", title: "Project management" },
  { id: "deploy-logs", title: "Deploy logs & auto-fix" },
  { id: "commit-history", title: "Commit history & revert" },
  { id: "models", title: "Model selection" },
];

export default function Code() {
  return (
    <DocsPage
      title="Code Builder"
      description="Build, deploy, and iterate on web applications with AI. Connect GitHub and a hosting provider, describe what you want, and Hudby generates the code, commits it, and deploys it live."
      category="Core Features"
      slug="code"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        The Code page is Hudby's AI-powered web app builder. It has two modes: <strong>Builder</strong>
        (for creating and deploying full web apps) and <strong>Code</strong> (for generating pure code
        without deployment). Both modes use Hudby's efficient AI models to generate code from your
        natural language descriptions.
      </P>
      <DocsFigure caption="The Code Builder layout: mode switcher and projects dropdown in the top bar, chat panel on the left, live preview on the right.">
        <CodeBuilderFigure />
      </DocsFigure>

      <H2 id="modes">Builder vs Code mode</H2>
      <P>Use the mode switcher in the top bar to choose:</P>
      <UL>
        <LI><strong>Builder</strong> — Full-stack web app builder. Creates a GitHub repository, generates files, commits them, and deploys to Netlify or Cloudflare. Best for creating deployable web apps.</LI>
        <LI><strong>Code</strong> — Pure code generation. The AI writes code that appears in a playground editor. No deployment, no GitHub. Best for snippets, scripts, and code you'll use elsewhere.</LI>
      </UL>

      <H2 id="builder-flow">The builder flow</H2>
      <P>When you describe an app in Builder mode, Hudby follows this pipeline:</P>
      <UL>
        <LI><strong>1. Planning</strong> — The AI analyzes your request, determines the framework, file structure, and build configuration.</LI>
        <LI><strong>2. Repository creation</strong> — A new GitHub repository is created under your account.</LI>
        <LI><strong>3. File generation</strong> — The AI generates each file one by one and commits them to the repository.</LI>
        <LI><strong>4. Code review</strong> — Before deploying, the AI reviews the generated code for issues.</LI>
        <LI><strong>5. Deployment</strong> — The hosting provider (Netlify or Cloudflare) builds and deploys the site from the GitHub repository.</LI>
        <LI><strong>6. Live preview</strong> — Once deployed, the live site appears in the preview panel.</LI>
      </UL>
      <Callout type="info" title="Continuous deployment">
        After the initial setup, your GitHub repo is linked to the hosting provider. Every time the AI
        pushes a new commit, the hosting provider automatically rebuilds and deploys — no manual
        trigger needed.
      </Callout>

      <H2 id="code-mode">Code mode</H2>
      <P>
        In Code mode, the AI generates code without deployment. Files appear in a playground editor
        where you can view, edit, and copy them. Code projects are saved to your account and can be
        reopened from the projects dropdown.
      </P>
      <P>
        Code mode is ideal for:
      </P>
      <UL>
        <LI>Generating scripts, utilities, and functions</LI>
        <LI>Prototyping code before integrating it into a project</LI>
        <LI>Learning by example — ask for code and study the output</LI>
      </UL>

      <H2 id="connections">GitHub &amp; hosting connections</H2>
      <P>
        Builder mode requires two connections (shown on the onboarding screen when you first visit):
      </P>
      <UL>
        <LI><strong>GitHub</strong> — The AI creates repositories and pushes code here. Connect your GitHub account from the onboarding screen or Connectors page.</LI>
        <LI><strong>Hosting provider</strong> — Choose Netlify or Cloudflare Pages. The AI creates a project and links it to your GitHub repo for continuous deployment.</LI>
      </UL>
      <Callout type="tip" title="Switching providers">
        You can switch between Netlify and Cloudflare at any time using the hosting switcher in the
        top bar. This resets the project's linking state and re-deploys on the new provider.
      </Callout>

      <H2 id="project-management">Project management</H2>
      <P>
        Use the projects dropdown in the top bar to switch between projects, create new ones, or
        reopen existing builds. Each project tracks its status (idle, planning, generating, deploying,
        deployed, error) and deployment URL.
      </P>
      <P>
        When you select an existing project and send a new message, the AI inspects the current
        repository state, plans the changes, writes the files, and redeploys — you don't start from
        scratch each time.
      </P>

      <H2 id="deploy-logs">Deploy logs &amp; auto-fix</H2>
      <P>
        If a deployment fails, the preview panel shows an error state with the failure message. Hudby
        automatically fetches the build logs from your hosting provider and feeds them to the AI.
      </P>
      <P>
        Click <strong>Continue &amp; Fix</strong> to have the AI read the logs, diagnose the build error,
        fix the code, and redeploy — all automatically. You can also view the raw logs by clicking
        <strong>View build logs</strong>.
      </P>
      <Callout type="info" title="Automatic log reading">
        When a deploy fails, Hudby fetches the logs in the background. The "Continue & Fix" button is
        always ready — it passes the logs to the AI so it can find and fix the bug without manual
        investigation.
      </Callout>

      <H2 id="commit-history">Commit history &amp; revert</H2>
      <P>
        The top bar includes a commit history dropdown that shows recent commits pushed by Hudby. You
        can revert to any earlier commit — Hudby creates a new revert commit on GitHub, and the
        hosting provider deploys it automatically.
      </P>
      <P>
        A GitHub repository link is also available in the top bar for quick access to your code on
        GitHub.
      </P>

      <H2 id="models">Model selection</H2>
      <P>
        Use the model picker in the chat composer to switch between Flash and Pro. For the Code
        Builder:
      </P>
      <UL>
        <LI><strong>Flash</strong> is recommended for most builds — it's fast and generates code efficiently.</LI>
        <LI><strong>Pro</strong> is better for complex, multi-file changes that require deeper reasoning.</LI>
      </UL>
      <P>
        See <a href="/docs/models" className="text-[var(--hudby-accent)] underline">Models</a> for details.
      </P>
    </DocsPage>
  );
}