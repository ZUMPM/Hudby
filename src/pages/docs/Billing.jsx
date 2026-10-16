import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import DocsFigure from "@/components/docs/DocsFigure";
import { CreditsFlowFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "how-credits-work", title: "How credits work" },
  { id: "topping-up", title: "Topping up" },
  { id: "frequencies", title: "Billing frequencies" },
  { id: "checkout", title: "The checkout flow" },
  { id: "transactions", title: "Transaction history" },
  { id: "usage", title: "Usage tracking" },
  { id: "auto-top-up", title: "Auto top-up" },
];

export default function Billing() {
  return (
    <DocsPage
      title="Billing & Credits"
      description="Credits power every AI response in Hudby. Learn how credits work, how to top up, and how to track your usage."
      category="Account"
      slug="billing"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        Hudby uses a credit-based system. You purchase credits with a credit card through Whop (our
        payment provider), and each AI response deducts a small amount based on the actual compute
        cost. Credits never expire.
      </P>
      <DocsFigure caption="Credits flow from purchase to usage: top up your wallet, then each AI request deducts a fraction of a credit based on the tokens consumed.">
        <CreditsFlowFigure />
      </DocsFigure>

      <H2 id="how-credits-work">How credits work</H2>
      <UL>
        <LI><InlineCode>$1 USD = 1 credit = 100 cents</InlineCode> in your wallet.</LI>
        <LI>Every AI response costs a fraction of a credit, based on tokens used and the model selected.</LI>
        <LI>Credits are shared across all features: chat, bots, code builder, and API.</LI>
      </UL>
      <Callout type="info" title="Low balance alerts">
        You can enable low balance alerts in Settings. When your wallet falls below the threshold
        (default: $1.00), you'll receive an email notification.
      </Callout>

      <H2 id="topping-up">Topping up</H2>
      <P>To add credits to your wallet:</P>
      <UL>
        <LI><strong>1.</strong> Go to the <a href="/billing" className="text-[var(--hudby-accent)] underline">Billing</a> page.</LI>
        <LI><strong>2.</strong> Enter an amount ($5 – $2,000) or pick a quick amount ($5, $10, $25, $50, $100).</LI>
        <LI><strong>3.</strong> Choose a billing frequency (one-time, weekly, monthly, or annual).</LI>
        <LI><strong>4.</strong> Click <strong>Checkout</strong> — a secure Whop payment popup opens.</LI>
        <LI><strong>5.</strong> Complete the payment. The popup closes automatically and your balance updates within a few seconds.</LI>
      </UL>

      <H2 id="frequencies">Billing frequencies</H2>
      <P>You can choose how often you're charged:</P>
      <UL>
        <LI><strong>One-time</strong> — A single purchase. Credits are added once and never expire.</LI>
        <LI><strong>Weekly</strong> — Automatic recurring charge every week.</LI>
        <LI><strong>Monthly</strong> — Automatic recurring charge every month.</LI>
        <LI><strong>Annual</strong> — Automatic recurring charge every year.</LI>
      </UL>
      <Callout type="tip" title="Recurring top-ups">
        Recurring frequencies are useful if you use Hudby regularly and want to maintain a minimum
        balance without manually topping up. You can cancel a recurring plan anytime from the Billing
        page or through Whop.
      </Callout>

      <H2 id="checkout">The checkout flow</H2>
      <P>
        When you click Checkout, Hudby creates a Whop checkout session and opens it in a secure popup
        embedded in the page. Your email is pre-filled and locked to your account email for security.
      </P>
      <P>
        After you complete payment, Whop redirects back to the Billing page. The popup closes
        automatically, a success banner appears, and Hudby polls your wallet to detect the credited
        balance — usually within a few seconds.
      </P>
      <Callout type="info" title="Payment processing">
        Payments are processed by Whop, a certified payment provider. Hudby never sees or stores your
        card details. The webhook from Whop credits your wallet automatically after a successful
        payment.
      </Callout>

      <H2 id="transactions">Transaction history</H2>
      <P>
        The Billing page shows your full transaction history, including:
      </P>
      <UL>
        <LI><strong>Top-ups</strong> — Credit purchases (positive amounts).</LI>
        <LI><strong>Usage deductions</strong> — Credits spent on AI responses (negative amounts).</LI>
        <LI><strong>Refunds</strong> — Reversed charges.</LI>
        <LI><strong>Promotional credits</strong> — Bonus credits added by admins.</LI>
      </UL>
      <P>
        You can paginate through history and export it as a CSV file for record-keeping.
      </P>

      <H2 id="usage">Usage tracking</H2>
      <P>
        Each AI response creates a usage record that tracks the model, input/output tokens, provider
        cost, and customer charge. You can see aggregate usage in the Billing page and individual
        records are linked to conversations and API requests.
      </P>
      <P>
        Your wallet tracks:
      </P>
      <UL>
        <LI><strong>Balance</strong> — Current available credits.</LI>
        <LI><strong>Reserved</strong> — Credits held for in-flight requests (released after completion).</LI>
        <LI><strong>Total credits</strong> — Lifetime credits added.</LI>
        <LI><strong>Total spent</strong> — Lifetime credits used.</LI>
      </UL>

      <H2 id="auto-top-up">Auto top-up</H2>
      <P>
        You can configure auto top-up in your wallet settings to automatically purchase credits when
        your balance falls below a threshold. This ensures you never run out of credits mid-conversation.
      </P>
      <Callout type="warning" title="Out of credits">
        If your balance reaches zero, AI responses will fail with an "out of credits" message. You can
        still browse your history and settings — just top up to resume.
      </Callout>
    </DocsPage>
  );
}