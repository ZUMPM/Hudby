import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import CodeBlock from "@/components/docs/CodeBlock";
import DocsFigure from "@/components/docs/DocsFigure";
import { AppLayoutFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "what-is-hudby", title: "What is Hudby?" },
  { id: "key-concepts", title: "Key concepts" },
  { id: "first-steps", title: "Your first steps" },
  { id: "interface-tour", title: "Interface tour" },
];

export default function GettingStarted() {
  return (
    <DocsPage
      title="Introduction"
      description="Hudby is an AI conversational interface with efficient, carefully optimized models. Chat, build apps, configure bots, connect external tools, and integrate programmatically — all from one place."
      category="Getting Started"
      slug="getting-started"
      sections={SECTIONS}
    >
      <H2 id="what-is-hudby">What is Hudby?</H2>
      <P>
        Hudby is a next-generation AI workspace that brings together conversational AI, app building,
        custom bot personas, and external integrations into a single, polished interface. It is powered
        by efficient, carefully optimized language models and uses the Model Context Protocol (MCP) to
        connect with hundreds of external services.
      </P>
      <P>With Hudby you can:</P>
      <UL>
        <LI>Chat with AI using Flash or Pro models, with voice input and multi-language support.</LI>
        <LI>Connect external services like GitHub, Slack, Notion, Sentry, and 100+ others as "connectors" that the AI can use in conversation.</LI>
        <LI>Create custom bot personas with specific knowledge, instructions, and connected tools.</LI>
        <LI>Build and deploy web applications to GitHub, Netlify, or Cloudflare directly from chat.</LI>
        <LI>Access Hudby programmatically through an OpenAI and Anthropic-compatible API.</LI>
      </UL>

      <H2 id="key-concepts">Key concepts</H2>
      <H3>Credits</H3>
      <P>
        Credits are how usage is measured. <InlineCode>$1 USD = 1 credit</InlineCode>. Every AI response
        consumes a small fraction of a credit based on the actual compute cost. You add credits by
        purchasing top-ups in the Billing page. See <a href="/docs/billing" className="text-[var(--hudby-accent)] underline">Billing &amp; Credits</a> for details.
      </P>
      <H3>Models</H3>
      <P>
        Hudby offers two models: <strong>Flash</strong> (fast and balanced for everyday tasks) and
        <strong> Pro</strong> (most capable, with deeper reasoning). You can switch models per message
        or set a default in Settings. See <a href="/docs/models" className="text-[var(--hudby-accent)] underline">Models</a>.
      </P>
      <H3>Connectors</H3>
      <P>
        Connectors are bridges to external services using the Model Context Protocol. When you connect a
        service like GitHub or Notion, the AI can read from and write to that service during your
        conversation — with your permission. See <a href="/docs/connectors" className="text-[var(--hudby-accent)] underline">Connectors</a>.
      </P>
      <H3>Bots</H3>
      <P>
        Bots are saved AI personas with custom instructions, knowledge documents, connected tools, and a
        preferred language. You can create private bots for yourself or publish them to the public
        directory. See <a href="/docs/bots" className="text-[var(--hudby-accent)] underline">Bots</a>.
      </P>

      <H2 id="first-steps">Your first steps</H2>
      <P>Here's a quick path to get the most out of Hudby:</P>
      <UL>
        <LI><strong>1. Create an account</strong> — Sign up at the login page. You'll start with a wallet you can top up.</LI>
        <LI><strong>2. Add credits</strong> — Go to Billing and purchase credits ($5 minimum). Credits power every AI response.</LI>
        <LI><strong>3. Start chatting</strong> — Open Chat, type a message, and press Enter. Switch between Flash and Pro using the model selector in the composer.</LI>
        <LI><strong>4. Connect a service</strong> — Visit the Connectors page and link an external service like GitHub or Notion. Then use <InlineCode>@</InlineCode> in chat to mention it.</LI>
        <LI><strong>5. Create a bot</strong> — Go to Bots and build a custom persona with specific instructions and knowledge.</LI>
        <LI><strong>6. Explore Code</strong> — Switch to the Code page to build and deploy web apps with AI.</LI>
      </UL>

      <Callout type="tip" title="Try voice input">
        Click the microphone icon in the chat composer to dictate your message using your browser's
        speech recognition. It works in your system's active language.
      </Callout>

      <H2 id="interface-tour">Interface tour</H2>
      <P>The main app is organized into these pages, accessible from the sidebar:</P>
      <DocsFigure caption="The Hudby workspace: conversation sidebar on the left, messages and composer in the center. Every feature is one click away in the sidebar.">
        <AppLayoutFigure />
      </DocsFigure>
      <UL>
        <LI><strong>Chat</strong> — Your primary conversational interface with conversation history, projects, and pinning.</LI>
        <LI><strong>Bots</strong> — Browse the public bot directory or manage your own custom bots.</LI>
        <LI><strong>Code</strong> — AI-powered web app builder with GitHub and hosting integration, plus a pure code mode.</LI>
        <LI><strong>Connectors</strong> — Browse, connect, and manage external service integrations.</LI>
        <LI><strong>API Keys</strong> — Create and manage API keys for programmatic access.</LI>
        <LI><strong>Billing</strong> — Purchase credits and view transaction history.</LI>
        <LI><strong>Affiliate</strong> — Earn commission by referring new users.</LI>
        <LI><strong>Settings</strong> — Manage your profile, theme, language, and account.</LI>
      </UL>
      <P>
        Each of these is documented in detail in its own article. Use the sidebar to navigate, or the
        search bar at the top to find what you need.
      </P>

      <Callout type="tip" title="A smarter approach to AI">
        Hudby uses carefully optimized, efficient AI models — delivering excellent results with
        significantly less computational power. Learn why that matters for your wallet and the
        planet in <a href="/docs/ai-efficiency" className="text-[var(--hudby-accent)] underline">AI Efficiency</a>.
      </Callout>
    </DocsPage>
  );
}