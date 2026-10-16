import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "flash", title: "Flash" },
  { id: "pro", title: "Pro" },
  { id: "pricing", title: "Pricing" },
  { id: "credits", title: "How credits are calculated" },
  { id: "choosing", title: "Choosing the right model" },
  { id: "efficiency", title: "Efficiency & data usage" },
];

export default function Models() {
  return (
    <DocsPage
      title="Models"
      description="Hudby is powered by DeepSeek language models. Understand the two available models, how pricing works, and how to choose the right one for your task."
      category="Reference"
      slug="models"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        Hudby uses DeepSeek's language models for all AI responses. There are two models available,
        each suited to different use cases:
      </P>
      <UL>
        <LI><strong>Flash</strong> (<InlineCode>deepseek-flash</InlineCode>) — Fast and balanced, for everyday tasks.</LI>
        <LI><strong>Pro</strong> (<InlineCode>deepseek-v4-pro</InlineCode>) — Most capable, with deeper reasoning.</LI>
      </UL>

      <H2 id="flash">Flash</H2>
      <P>
        Flash is the default model. It's fast, cost-effective, and handles most conversations, drafting,
        and general questions well. Thinking (hidden reasoning) is disabled on Flash to keep responses
        quick and affordable.
      </P>
      <P>Best for:</P>
      <UL>
        <LI>Everyday chat and questions</LI>
        <LI>Drafting emails, messages, and documents</LI>
        <LI>Quick code snippets and explanations</LI>
        <LI>Summarization and simple analysis</LI>
      </UL>

      <H2 id="pro">Pro</H2>
      <P>
        Pro is the most capable model. It has thinking enabled, which means it performs deeper
        reasoning before responding. This makes it slower and more credit-intensive, but better at
        complex tasks.
      </P>
      <P>Best for:</P>
      <UL>
        <LI>Complex code generation and debugging</LI>
        <LI>Multi-step reasoning and analysis</LI>
        <LI>Mathematical or logical problems</LI>
        <LI>Tasks requiring careful, thorough responses</LI>
      </UL>

      <H2 id="pricing">Pricing</H2>
      <P>
        DeepSeek charges per million tokens, with separate rates for input (cache hit / cache miss) and
        output. Rates vary between peak and off-peak hours — off-peak rates are exactly half of peak
        rates.
      </P>
      <H3>Flash (per 1M tokens)</H3>
      <UL>
        <LI>Input (cache hit): $0.006 peak / $0.003 off-peak</LI>
        <LI>Input (cache miss): $0.30 peak / $0.15 off-peak</LI>
        <LI>Output: $1.20 peak / $0.60 off-peak</LI>
      </UL>
      <H3>Pro (per 1M tokens)</H3>
      <UL>
        <LI>Input (cache hit): $0.044 peak / $0.022 off-peak</LI>
        <LI>Input (cache miss): $1.32 peak / $0.66 off-peak</LI>
        <LI>Output: $3.96 peak / $1.98 off-peak</LI>
      </UL>
      <Callout type="info" title="Peak vs off-peak">
        DeepSeek applies discounted "off-peak" pricing during lower-traffic periods. Hudby automatically
        detects whether a request falls in peak or off-peak and charges accordingly.
      </Callout>

      <H2 id="credits">How credits are calculated</H2>
      <P>
        The amount charged to your wallet is the actual DeepSeek API cost multiplied by a configurable
        multiplier (default: 10×). This multiplier covers platform infrastructure, development, and
        operations.
      </P>
      <P>
        <InlineCode>customer charge = DeepSeek API cost × multiplier</InlineCode>
      </P>
      <P>
        Because most chat responses use only a few thousand tokens, the actual cost per response is
        typically a tiny fraction of a credit. For example, a typical Flash response with 500 input
        tokens and 200 output tokens at peak rates costs roughly $0.0003 × 10 = $0.003 — less than a
        third of a cent.
      </P>
      <Callout type="tip" title="$1 = 1 credit">
        Credits are denominated in dollars: $1 USD deposited = 1 credit = 100 cents in your wallet.
        This makes it easy to track spending — if your wallet shows 5.00 credits, you have $5.00 of
        usage available.
      </Callout>

      <H2 id="choosing">Choosing the right model</H2>
      <P>As a rule of thumb:</P>
      <UL>
        <LI>Start with <strong>Flash</strong> for most tasks. It's fast and inexpensive.</LI>
        <LI>Switch to <strong>Pro</strong> when you need deeper reasoning, complex code, or careful analysis.</LI>
        <LI>If Flash's response isn't good enough, resend the same message with Pro selected.</LI>
        <LI>For the Code Builder, Flash is recommended for speed; Pro for complex multi-file changes.</LI>
      </UL>
      <P>You can set a default model in <a href="/docs/settings" className="text-[var(--hudby-accent)] underline">Settings</a> so you don't have to pick every time.</P>

      <H2 id="efficiency">Efficiency &amp; data usage</H2>
      <P>
        Hudby is designed to be efficient with both credits and data. Here's how:
      </P>
      <UL>
        <LI><strong>Token caching</strong> — DeepSeek caches repeated input prefixes, so follow-up messages in the same conversation cost less (cache hit rate is lower than cache miss).</LI>
        <LI><strong>Thinking disabled on Flash</strong> — Flash doesn't use hidden reasoning tokens, which keeps responses fast and affordable.</LI>
        <LI><strong>Per-request billing</strong> — You're charged only for the tokens actually used, not a flat rate. Short questions cost less than long ones.</LI>
        <LI><strong>Spending limits</strong> — API keys can have daily and total credit limits to prevent unexpected charges.</LI>
      </UL>
      <P>
        Because DeepSeek's models are optimized for efficiency, using Hudby for typical chat tasks
        consumes very few resources per interaction. The platform's multiplier ensures sustainable
        operation while keeping per-response costs low for users.
      </P>
      <Callout type="tip" title="Why efficiency matters">
        Choosing efficient models isn't just about cost — it's about energy, accessibility, and
        environmental impact too. Learn the bigger picture in <a href="/docs/ai-efficiency" className="text-[var(--hudby-accent)] underline">AI Efficiency</a>.
      </Callout>
    </DocsPage>
  );
}