import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";

const SECTIONS = [
  { id: "common-issues", title: "Common issues" },
  { id: "credits", title: "Credits & billing" },
  { id: "connectors", title: "Connectors" },
  { id: "code-builder", title: "Code builder" },
  { id: "api", title: "API" },
  { id: "account", title: "Account" },
  { id: "faq", title: "FAQ" },
];

export default function Troubleshooting() {
  return (
    <DocsPage
      title="Troubleshooting"
      description="Solutions to common issues, error guides, and frequently asked questions."
      category="Reference"
      slug="troubleshooting"
      sections={SECTIONS}
    >
      <H2 id="common-issues">Common issues</H2>

      <H3>"You're out of credits"</H3>
      <P>
        Your wallet balance has reached zero. Go to <a href="/billing" className="text-[var(--hudby-accent)] underline">Billing</a> and purchase credits to resume. AI responses require credits — even a small top-up ($5) is enough for hundreds of chat messages.
      </P>

      <H3>AI response is slow or cut off</H3>
      <P>
        Long responses may be cut off if they exceed the model's output limit. Try asking for a smaller piece, or switch to Pro which has a higher output capacity. If responses are consistently slow, the DeepSeek API may be under heavy load — wait a moment and retry.
      </P>

      <H3>"The AI returned an unreadable response"</H3>
      <P>
        This happens when the AI's output couldn't be parsed (usually a JSON formatting issue in the Code Builder). Click <strong>Continue &amp; Fix</strong> or resend your message — the AI will retry with a cleaner format.
      </P>

      <H2 id="credits">Credits &amp; billing</H2>

      <H3>My balance didn't update after payment</H3>
      <P>
        After completing a Whop checkout, your balance updates within a few seconds via a webhook. If it doesn't appear:
      </P>
      <UL>
        <LI>Wait up to 30 seconds — webhook delivery can have a slight delay.</LI>
        <LI>Refresh the Billing page — the wallet is re-fetched on load.</LI>
        <LI>Check your transaction history — the top-up may have been credited but the display didn't refresh.</LI>
        <LI>If it's still missing after a minute, the webhook may have failed. Contact support.</LI>
      </UL>

      <H3>Recurring charge I didn't expect</H3>
      <P>
        If you selected a recurring frequency (weekly, monthly, annual) when topping up, Whop will charge you automatically on that schedule. You can cancel a recurring plan from the Billing page or through your Whop account.
      </P>

      <H2 id="connectors">Connectors</H2>

      <H3>Connector shows "expired"</H3>
      <P>
        OAuth tokens expire periodically. Go to the <a href="/connectors" className="text-[var(--hudby-accent)] underline">Connectors</a> page, find the expired connector, and click <strong>Reconnect</strong>. Follow the OAuth flow again to get a fresh token.
      </P>

      <H3>Connector shows "error"</H3>
      <P>
        This usually means the authentication failed or the MCP server is unreachable. Try:
      </P>
      <UL>
        <LI>Reconnecting the connector.</LI>
        <LI>For API key connectors, verify the key is still valid in the service's settings.</LI>
        <LI>For custom connectors, verify the MCP server URL is correct and accessible.</LI>
      </UL>

      <H3>Tool call keeps getting denied</H3>
      <P>
        If you set a connector to "deny all" or added a per-tool override that blocks the tool, calls will be silently blocked. Check the connector's permission settings on the Connectors page and switch to "ask" or "approve all" if needed.
      </P>

      <H2 id="code-builder">Code builder</H2>

      <H3>Deployment failed</H3>
      <P>
        If your deployment fails, the preview panel shows the error. Click <strong>Continue &amp; Fix</strong> — Hudby automatically fetches the build logs and has the AI diagnose and fix the issue. If the fix doesn't work, check:
      </P>
      <UL>
        <LI>Your GitHub and hosting connections are still active (reconnect if expired).</LI>
        <LI>The build command and output directory are correct for your framework.</LI>
        <LI>Environment variables are set if the app requires them.</LI>
      </UL>

      <H3>GitHub rate limit</H3>
      <P>
        GitHub has API rate limits. If you hit one, wait a few minutes before trying again. Hudby handles secondary rate limits automatically with backoff, but rapid project creation can still trigger limits.
      </P>

      <H3>Cloudflare "can't see your GitHub account"</H3>
      <P>
        Cloudflare error 8000011 means Cloudflare doesn't have a GitHub link set up. Installing the Cloudflare app on GitHub isn't enough — you need to connect GitHub from the Cloudflare dashboard (Workers &amp; Pages → Create → Pages → Import an existing Git repository), then click Continue.
      </P>

      <H2 id="api">API</H2>

      <H3>401 Unauthorized</H3>
      <P>
        Your API key is invalid, revoked, or missing from the request header. Verify the key starts with <InlineCode>hudby_live_</InlineCode> and is included as <InlineCode>Authorization: Bearer hudby_live_...</InlineCode>.
      </P>

      <H3>402 Payment required</H3>
      <P>
        Your wallet is out of credits. Top up in the Billing page and retry. If using an API key with a daily or total credit limit, the limit may have been reached — check the key's status on the API Keys page.
      </P>

      <H3>429 Rate limit</H3>
      <P>
        You've exceeded the rate limit. Wait and retry, or reduce your request frequency. You can set a custom per-key RPM when creating an API key.
      </P>

      <H3>Key is "paused" or "revoked"</H3>
      <P>
        A paused key has hit its daily credit limit and will resume tomorrow. A revoked key has hit its total credit limit and is permanently disabled. Create a new key if needed.
      </P>

      <H2 id="account">Account</H2>

      <H3>Can't log in</H3>
      <P>
        Make sure you're using the correct email and password. If you forgot your password, use the "Forgot password" link on the login page. If your account was banned or deleted, you'll see a message explaining the situation.
      </P>

      <H3>Email verification didn't arrive</H3>
      <P>
        After registering, you'll receive a verification code by email. Check your spam folder. If it didn't arrive, use the "Resend code" button on the verification screen.
      </P>

      <H2 id="faq">FAQ</H2>

      <H3>Do credits expire?</H3>
      <P>No. Credits you purchase are yours until you use them. They do not expire.</P>

      <H3>Can I get a refund?</H3>
      <P>
        Credits are non-refundable once used. If you believe you were charged in error, contact support.
      </P>

      <H3>Is my data private?</H3>
      <P>
        Your conversations, bots, and API keys are private to your account. Uploaded knowledge files are stored privately. Only admins can see aggregate usage data for billing purposes.
      </P>

      <H3>Can I use Hudby without paying?</H3>
      <P>
        Hudby requires credits for AI responses. You need to purchase credits to use chat, bots, code builder, and API features. The interface (settings, connectors page, billing) is free to browse.
      </P>

      <H3>Which DeepSeek model should I use?</H3>
      <P>
        Start with Flash for most tasks. Switch to Pro for complex reasoning, code generation, or when Flash's response isn't sufficient. See <a href="/docs/models" className="text-[var(--hudby-accent)] underline">Models</a>.
      </P>

      <H3>Can I use my own MCP server?</H3>
      <P>
        Yes. Add a custom connector on the Connectors page with your MCP server URL and API key. See <a href="/docs/connectors" className="text-[var(--hudby-accent)] underline">Connectors</a>.
      </P>

      <H3>How does the affiliate program work?</H3>
      <P>
        You earn 50% recurring commission on every referral. Create affiliate links on the Affiliate page and share them. See <a href="/docs/affiliate" className="text-[var(--hudby-accent)] underline">Affiliate Program</a>.
      </P>

      <H3>Is Hudby environmentally efficient?</H3>
      <P>
        Yes. Hudby uses carefully optimized, efficient AI models that deliver excellent results with
        significantly less computational power than larger, resource-intensive alternatives. This
        means lower energy use per response, lower costs, and a smaller footprint. See <a href="/docs/ai-efficiency" className="text-[var(--hudby-accent)] underline">AI Efficiency</a>.
      </P>
    </DocsPage>
  );
}