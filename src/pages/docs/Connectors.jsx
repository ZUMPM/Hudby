import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import CodeBlock from "@/components/docs/CodeBlock";
import DocsFigure from "@/components/docs/DocsFigure";
import { ConnectorFlowFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "how-they-work", title: "How connectors work" },
  { id: "adding", title: "Adding a connector" },
  { id: "auth-types", title: "Authentication types" },
  { id: "custom", title: "Custom connectors" },
  { id: "permissions", title: "Permissions & approval" },
  { id: "using-in-chat", title: "Using connectors in chat" },
  { id: "troubleshooting", title: "Troubleshooting" },
];

export default function Connectors() {
  return (
    <DocsPage
      title="Connectors"
      description="Connectors bridge Hudby to external services using the Model Context Protocol (MCP). Connect GitHub, Slack, Notion, Sentry, and 100+ other services, then let the AI use them in conversation."
      category="Integrations"
      slug="connectors"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        A connector is a live link between Hudby and an external service. Once connected, the AI can
        discover the service's available tools (functions) and call them during your conversation —
        for example, searching Linear issues, reading a Notion page, or listing GitHub repositories.
      </P>
      <P>
        Hudby supports 100+ services out of the box through its connector catalog, and you can add
        custom connectors for any MCP-compatible server.
      </P>

      <H2 id="how-they-work">How connectors work</H2>
      <P>Connectors use the <strong>Model Context Protocol (MCP)</strong> — an open standard for connecting AI to external tools and data sources. Here's the flow:</P>
      <UL>
        <LI><strong>1. Connect</strong> — You authenticate with a service (via OAuth or API key). Hudby stores the connection and fetches the list of available tools.</LI>
        <LI><strong>2. Activate</strong> — In chat, you toggle a connector on or mention it with <InlineCode>@</InlineCode>. The AI now knows the connector's tools are available.</LI>
        <LI><strong>3. Call</strong> — When the AI decides a tool is needed, it sends a tool call request. With the default "ask" permission mode, a popup asks you to approve before the call executes.</LI>
        <LI><strong>4. Result</strong> — The tool's response is fed back to the AI, which uses it to continue the conversation.</LI>
      </UL>

      <Callout type="info" title="MCP protocol">
        Each connector is backed by an MCP server — either a remote hosted server (like
        <InlineCode>mcp.sentry.dev/mcp</InlineCode>) or a custom URL you provide. The server exposes
        tools, and Hudby calls them using the MCP standard.
      </Callout>
      <DocsFigure caption="The connector lifecycle: connect once, activate in chat, the AI calls tools as needed, results flow back into the conversation.">
        <ConnectorFlowFigure />
      </DocsFigure>

      <H2 id="adding">Adding a connector</H2>
      <P>To add a connector from the catalog:</P>
      <UL>
        <LI><strong>1.</strong> Go to the <a href="/connectors" className="text-[var(--hudby-accent)] underline">Connectors</a> page.</LI>
        <LI><strong>2.</strong> Browse or search the catalog by category (Developer Tools, Productivity, Databases, etc.).</LI>
        <LI><strong>3.</strong> Click a connector to open its detail card.</LI>
        <LI><strong>4.</strong> Follow the authentication flow — either OAuth (redirects to the service's login) or API key (paste a token).</LI>
        <LI><strong>5.</strong> Once connected, the connector appears in your connected list and is available in chat.</LI>
      </UL>

      <H2 id="auth-types">Authentication types</H2>
      <P>Connectors support several authentication methods:</P>
      <UL>
        <LI><strong>OAuth</strong> — The service redirects you to its login page. You authorize Hudby, and a token is stored securely. Used by Sentry, Linear, Notion, Cloudflare, and others.</LI>
        <LI><strong>API key / PAT</strong> — You paste a personal access token or API key from the service's settings. Used by GitHub, Netlify, Slack, and others.</LI>
        <LI><strong>Bearer token</strong> — A raw bearer token sent in the Authorization header.</LI>
        <LI><strong>None</strong> — No authentication required (for public MCP servers).</LI>
      </UL>
      <P>
        Each connector's detail card includes setup instructions specific to that service — where to
        find your API key, what scopes to select, and what redirect URL to use.
      </P>

      <H2 id="custom">Custom connectors</H2>
      <P>
        If a service isn't in the catalog, or you have your own MCP server, you can add a custom
        connector:
      </P>
      <UL>
        <LI><strong>1.</strong> On the Connectors page, click <strong>Add custom</strong>.</LI>
        <LI><strong>2.</strong> Enter a name, the MCP server URL, and an optional description and favicon URL.</LI>
        <LI><strong>3.</strong> Choose the auth type (API key, bearer, or none) and provide credentials if needed.</LI>
        <LI><strong>4.</strong> Hudby connects to the server, discovers its tools, and adds it to your connector list.</LI>
      </UL>
      <Callout type="tip" title="Custom MCP servers">
        Custom connectors work with any MCP-compliant server. If you run your own MCP server (for
        example, a local tool or a private API wrapper), enter its URL and API key to connect.
      </Callout>

      <H2 id="permissions">Permissions &amp; approval</H2>
      <P>Each connector has a permission mode that controls how tool calls are handled:</P>
      <UL>
        <LI><strong>Ask (default)</strong> — Every tool call shows a popup. You approve or deny each action before it runs.</LI>
        <LI><strong>Approve all</strong> — All tool calls from this connector run automatically without asking.</LI>
        <LI><strong>Deny all</strong> — All tool calls are blocked. The connector is connected but inactive.</LI>
      </UL>
      <P>
        You can also set <strong>per-tool overrides</strong> — allow or deny specific tools within a
        connector. For example, you might allow a "search" tool but deny a "delete" tool.
      </P>
      <Callout type="warning" title="Security recommendation">
        Keep the default "ask" mode for connectors that can modify data (like GitHub, Slack, or
        Notion). Only use "approve all" for read-only connectors or ones you fully trust.
      </Callout>

      <H2 id="using-in-chat">Using connectors in chat</H2>
      <P>Once connected, there are two ways to use a connector in a conversation:</P>
      <UL>
        <LI><strong>Connector picker</strong> — Click the plug icon in the chat composer to toggle connectors on or off for your next message.</LI>
        <LI><strong>Mention</strong> — Type <InlineCode>@</InlineCode> in the composer followed by the connector name. An autocomplete dropdown appears — select the connector to activate it.</LI>
      </UL>
      <P>
        When a connector is active, its favicon appears as a pill in your message text. The AI sees the
        connector's tools and can call them as needed. Tool call results appear as special messages in
        the conversation, showing what was called and what was returned.
      </P>

      <H2 id="troubleshooting">Troubleshooting</H2>
      <H3>Connector shows "expired" or "error"</H3>
      <P>
        OAuth tokens can expire. Go to the Connectors page, find the connector, and click
        <strong> reconnect</strong>. If it's an API key connector, verify the key is still valid in the
        service's settings.
      </P>
      <H3>Tool call was denied</H3>
      <P>
        If you accidentally denied a tool call, just send another message asking the AI to try again.
        You'll get the approval popup again.
      </P>
      <H3>Connector not appearing in chat</H3>
      <P>
        Make sure the connector's status is "connected" on the Connectors page. If it's in "error" or
        "expired" state, it won't appear in the chat picker.
      </P>
      <H3>Custom connector shows no tools</H3>
      <P>
        Verify the MCP server URL is correct and accessible. If the server requires authentication,
        make sure the API key or bearer token is valid. Hudby fetches tools when connecting — if the
        server is unreachable, no tools will appear.
      </P>
    </DocsPage>
  );
}