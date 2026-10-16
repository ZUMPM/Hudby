import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import DocsFigure from "@/components/docs/DocsFigure";
import { ChatComposerFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "starting-a-chat", title: "Starting a chat" },
  { id: "models", title: "Choosing a model" },
  { id: "connectors-in-chat", title: "Connectors in chat" },
  { id: "bots-in-chat", title: "Using bots" },
  { id: "link-references", title: "Link references" },
  { id: "voice-input", title: "Voice input" },
  { id: "history", title: "Conversation history" },
  { id: "languages", title: "Languages" },
];

export default function Chat() {
  return (
    <DocsPage
      title="Chat"
      description="The Chat page is your primary conversational interface. Start conversations, switch models, use connectors, attach bots, reference links, and manage your history."
      category="Core Features"
      slug="chat"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        The Chat page is where you interact with Hudby's AI. It has a conversation list on the left
        (sidebar), messages in the center, and a composer at the bottom with model selection, connector
        toggles, bot picker, link references, and voice input.
      </P>
      <DocsFigure caption="The chat composer: connector picker, bot picker, and link references on the left; voice input, model selector, and send button on the right.">
        <ChatComposerFigure />
      </DocsFigure>

      <H2 id="starting-a-chat">Starting a chat</H2>
      <P>
        Click <strong>New chat</strong> in the sidebar to start a fresh conversation. Type your message
        in the composer and press <InlineCode>Enter</InlineCode> to send. Use
        <InlineCode>Shift + Enter</InlineCode> for a new line. The AI streams its response token by token.
      </P>
      <P>
        Each conversation is saved automatically and appears in the sidebar. You can rename, pin, or
        organize conversations into projects.
      </P>
      <Callout type="tip" title="Keyboard shortcuts">
        <InlineCode>Enter</InlineCode> sends your message. <InlineCode>Shift + Enter</InlineCode> inserts
        a new line. Type <InlineCode>@</InlineCode> to mention a connector. Click the microphone icon to
        dictate with voice.
      </Callout>

      <H2 id="models">Choosing a model</H2>
      <P>
        Use the model selector in the composer toolbar to switch between:
      </P>
      <UL>
        <LI><strong>Flash</strong> — Fast and balanced for everyday tasks. Best for quick questions, drafting, and most conversations.</LI>
        <LI><strong>Pro</strong> — Most capable model with deeper reasoning. Best for complex analysis, code generation, and tasks requiring careful thought.</LI>
      </UL>
      <P>
        Pro uses more credits per response because it processes more tokens. You can set a default model
        in Settings. See <a href="/docs/models" className="text-[var(--hudby-accent)] underline">Models</a> for pricing details.
      </P>

      <Callout type="info" title="Credits per response">
        Most chat responses cost a tiny fraction of a credit. The exact amount depends on the model,
        input length, and output length. You can see your usage in the Billing page's transaction history.
      </Callout>

      <H2 id="connectors-in-chat">Connectors in chat</H2>
      <P>
        Connectors let the AI interact with external services during your conversation. To use a
        connector in chat:
      </P>
      <UL>
        <LI><strong>Connector picker</strong> — Click the plug icon in the composer toolbar to toggle which connected services are active for your next message.</LI>
        <LI><strong>Mention syntax</strong> — Type <InlineCode>@</InlineCode> followed by a connector name (e.g. <InlineCode>@GitHub</InlineCode>) to mention and activate it inline.</LI>
      </UL>
      <P>
        When a connector is active, the AI may call its tools to fetch data or perform actions. For
        security, tool calls require your approval by default — a popup appears asking you to approve or
        deny each action. You can change this per-connector in the Connectors page.
      </P>
      <Callout type="warning" title="Tool approval">
        By default, every connector tool call asks for your approval before executing. You can set a
        connector to "approve all" or "deny all" in its settings, but the default "ask" mode is
        recommended for safety.
      </Callout>

      <H2 id="bots-in-chat">Using bots</H2>
      <P>
        Bots are custom AI personas with specific instructions, knowledge, and tools. To use a bot in
        chat:
      </P>
      <UL>
        <LI>Click the bot icon in the composer toolbar to open the bot picker.</LI>
        <LI>Browse your own bots or the public directory.</LI>
        <LI>Select a bot to apply its system prompt, knowledge, and connector associations to your conversation.</LI>
        <LI>An active bot banner appears in the composer. Click it to clear the selection.</LI>
      </UL>
      <P>
        See <a href="/docs/bots" className="text-[var(--hudby-accent)] underline">Bots</a> for how to create your own.
      </P>

      <H2 id="link-references">Link references</H2>
      <P>
        You can provide web pages as reference context for the AI. Click the link icon in the composer
        toolbar to open the link picker, where you can manage link projects and select URLs to include.
        Selected links are passed to the AI as context for your next message — useful for asking questions
        about specific web pages or documentation.
      </P>

      <H2 id="voice-input">Voice input</H2>
      <P>
        Click the microphone icon in the composer to dictate your message using your browser's built-in
        speech recognition. The transcript streams into the composer as you speak. Click again to stop.
        Voice input uses your system's active language and works entirely in your browser — no audio is
        sent to a server.
      </P>

      <H2 id="history">Conversation history</H2>
      <P>
        The sidebar organizes your conversations into:
      </P>
      <UL>
        <LI><strong>Pinned</strong> — Conversations you've pinned for quick access.</LI>
        <LI><strong>Projects</strong> — Conversations grouped into project folders you create.</LI>
        <LI><strong>Today / Yesterday / Earlier</strong> — Automatic date-based grouping.</LI>
      </UL>
      <P>
        Hover over a conversation to see actions: rename, pin/unpin, move to project, or delete. Use the
        search bar at the top of the sidebar to find conversations by title.
      </P>

      <H2 id="languages">Languages</H2>
      <P>
        Hudby supports auto-detection of your language, or you can set a specific response language in
        Settings. The UI itself is also translatable — when you select a language, Hudby translates the
        interface once and caches it. See <a href="/docs/settings" className="text-[var(--hudby-accent)] underline">Settings</a>.
      </P>
    </DocsPage>
  );
}