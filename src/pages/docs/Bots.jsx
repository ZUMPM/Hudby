import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import DocsFigure from "@/components/docs/DocsFigure";
import { BotArchitectureFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "creating", title: "Creating a bot" },
  { id: "builder-fields", title: "Bot builder fields" },
  { id: "knowledge", title: "Knowledge & documents" },
  { id: "links", title: "Knowledge links" },
  { id: "connectors", title: "Connector associations" },
  { id: "language", title: "Language setting" },
  { id: "visibility", title: "Visibility & publishing" },
  { id: "directory", title: "Public directory & voting" },
  { id: "using", title: "Using a bot in chat" },
];

export default function Bots() {
  return (
    <DocsPage
      title="Bots"
      description="Bots are custom AI personas with specific instructions, knowledge, connected tools, and a preferred language. Create private assistants for yourself or publish them to the public directory."
      category="Core Features"
      slug="bots"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        A bot is a saved configuration that shapes how the AI behaves. When you select a bot in chat,
        its instructions, knowledge documents, link references, and connector associations are applied
        to the conversation.
      </P>
      <DocsFigure caption="A bot combines identity and instructions, knowledge, reference links, connected tools, and a preferred language — all applied automatically when you select it in chat.">
        <BotArchitectureFigure />
      </DocsFigure>
      <P>
        Bots let you create specialized assistants — a coding helper, a research
        analyst, a customer support agent, or anything you can describe.
      </P>

      <H2 id="creating">Creating a bot</H2>
      <P>To create a new bot:</P>
      <UL>
        <LI><strong>1.</strong> Go to the <a href="/bots" className="text-[var(--hudby-accent)] underline">Bots</a> page and click <strong>New bot</strong>.</LI>
        <LI><strong>2.</strong> Enter a name and optional description.</LI>
        <LI><strong>3.</strong> Fill in the bot builder fields (described below).</LI>
        <LI><strong>4.</strong> Add saved Sources, documentation links, text or Code snapshots if needed.</LI>
        <LI><strong>5.</strong> Associate connectors the bot should use.</LI>
        <LI><strong>6.</strong> Set visibility (private or public) and save.</LI>
      </UL>

      <H2 id="builder-fields">Bot builder fields</H2>
      <P>The bot builder includes these fields that shape the AI's behavior:</P>
      <UL>
        <LI><strong>Identity role</strong> — Who the bot is (e.g. "Senior Python developer", "Customer support agent").</LI>
        <LI><strong>Primary purpose</strong> — What the bot does (e.g. "Help users debug Python code").</LI>
        <LI><strong>Key responsibilities</strong> — The main tasks the bot handles.</LI>
        <LI><strong>Preferred workflow</strong> — How the bot should approach tasks (e.g. "Ask clarifying questions before answering").</LI>
        <LI><strong>Response style</strong> — Tone and format (e.g. "Concise, technical, with code examples").</LI>
        <LI><strong>Output format</strong> — How responses should be structured (e.g. "Use markdown with headers and code blocks").</LI>
        <LI><strong>Rules &amp; limitations</strong> — What the bot should or shouldn't do.</LI>
        <LI><strong>Additional instructions</strong> — Any extra guidance.</LI>
        <LI><strong>Good examples</strong> — Sample interactions that demonstrate ideal behavior.</LI>
        <LI><strong>Things to avoid</strong> — Patterns or responses to steer away from.</LI>
        <LI><strong>Ambiguous handling</strong> — What to do when a request is unclear.</LI>
        <LI><strong>Follow-up questions</strong> — Whether and when the bot should ask follow-ups.</LI>
        <LI><strong>Main instructions</strong> — A free-form system prompt for anything not covered above.</LI>
      </UL>
      <Callout type="tip" title="Start simple">
        You don't need to fill every field. A name, identity role, and primary purpose are enough to
        get started. You can refine the bot over time.
      </Callout>

      <H2 id="knowledge">Knowledge &amp; documents</H2>
      <P>
        Bot knowledge uses the same flat <strong>Sources</strong> library available from Chat and Code.
        Open the Knowledge &amp; Documentation section in the bot builder to add a link, paste text,
        upload a supported text-based file, or reuse a saved source.
      </P>
      <UL>
        <LI><strong>Saved text and files</strong> — Add a saved source to include its extracted text in the bot's knowledge.</LI>
        <LI><strong>Code snapshots</strong> — Add a Code project to include a snapshot of its readable project files. The snapshot does not change the original project.</LI>
        <LI><strong>Links</strong> — Add documentation URLs. Hudby fetches the page content when the bot is used in chat.</LI>
      </UL>
      <P>
        Selected documents are stored with the bot configuration and included as reference context
        when the bot responds. Changes to a source in your library do not silently rewrite an
        existing bot snapshot; remove and add the source again when you want to refresh it.
      </P>
      <Callout type="info" title="Supported file content">
        Text-based files such as TXT, Markdown, CSV, JSON, YAML, XML and HTML can be extracted.
        PDFs and images can be stored in Sources, but OCR or visual extraction is not currently
        available for bot knowledge.
      </Callout>

      <H2 id="links">Knowledge links</H2>
      <P>
        Add a URL directly in the bot builder or reuse a link already saved in Sources. Each link is
        stored in the unified Sources library and attached to the bot as a reference URL. Hudby reads
        up to five bot knowledge links for each chat request, so prioritize the most relevant pages.
      </P>

      <H2 id="connectors">Connector associations</H2>
      <P>
        You can associate connectors with a bot. When the bot is active in chat, these connectors are
        automatically available — the user doesn't need to manually toggle them. This is useful for
        bots that always need access to a specific service (e.g. a GitHub bot that always needs the
        GitHub connector).
      </P>
      <P>
        Associated connectors appear as favicons on the bot card and in the bot picker.
      </P>

      <H2 id="language">Language setting</H2>
      <P>
        Each bot can have a preferred response language (e.g. "Spanish", "French", "Japanese"). When
        set, the bot responds in that language regardless of the user's settings. Leave it empty for
        "Auto" — the bot responds in whatever language the user writes in.
      </P>

      <H2 id="visibility">Visibility &amp; publishing</H2>
      <P>Bots have two visibility levels:</P>
      <UL>
        <LI><strong>Private</strong> — Only you can use this bot. It never appears in the public directory.</LI>
        <LI><strong>Public</strong> — The bot is submitted to the public directory. An admin reviews and approves it before it becomes visible to other users.</LI>
      </UL>
      <Callout type="info" title="Approval process">
        When you set a bot to public, its approval status becomes "pending" until an admin reviews it.
        Once approved, it appears in the public bot directory and other users can use and vote on it.
      </Callout>

      <H2 id="directory">Public directory &amp; voting</H2>
      <P>
        The public bot directory lets you discover and use bots created by others. Each bot card shows
        its name, description, associated connectors, and vote counts. You can upvote or downvote bots
        you use — this helps surface the best ones to other users.
      </P>
      <P>
        Bots also track a <strong>chat count</strong> — the number of times they've been used in
        conversation — which gives a sense of their popularity.
      </P>

      <H2 id="using">Using a bot in chat</H2>
      <P>To use a bot in a conversation:</P>
      <UL>
        <LI>Open the chat composer and click the bot icon in the toolbar.</LI>
        <LI>Browse your bots or the public directory.</LI>
        <LI>Select a bot — its instructions, knowledge, and connectors are applied.</LI>
        <LI>An active bot banner appears in the composer. Click the X on the banner to clear it.</LI>
      </UL>
      <P>
        The bot's settings persist for the conversation. Start a new chat to return to the default AI
        behavior.
      </P>
    </DocsPage>
  );
}