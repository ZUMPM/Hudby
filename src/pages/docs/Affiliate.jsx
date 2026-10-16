import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import DocsFigure from "@/components/docs/DocsFigure";
import { ReferralFlowFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "how-it-works", title: "How it works" },
  { id: "creating-links", title: "Creating affiliate links" },
  { id: "tracking", title: "Tracking signups" },
  { id: "dashboard", title: "Whop dashboard" },
  { id: "payouts", title: "Payouts" },
];

export default function Affiliate() {
  return (
    <DocsPage
      title="Affiliate Program"
      description="Earn 50% recurring commission on every referral, for life. Create short links, track signups, and manage payouts through Whop."
      category="Account"
      slug="affiliate"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        Hudby's affiliate program lets you earn commission by referring new users. When someone signs
        up through your affiliate link and makes a purchase, you earn 50% of their payment —
        recurring for as long as they remain a paying customer.
      </P>
      <DocsFigure caption="The referral lifecycle: share your link, a new user signs up, they purchase credits, and you earn 50% recurring commission for as long as they remain a paying customer.">
        <ReferralFlowFigure />
      </DocsFigure>
      <Callout type="tip" title="50% recurring commission">
        You earn 50% of every payment your referrals make, including recurring subscriptions. This
        means a single referral on a monthly plan generates income every month, indefinitely.
      </Callout>

      <H2 id="how-it-works">How it works</H2>
      <UL>
        <LI><strong>1.</strong> You create a short affiliate link on the <a href="/affiliate" className="text-[var(--hudby-accent)] underline">Affiliate</a> page.</LI>
        <LI><strong>2.</strong> You share the link (social media, blog, direct message, etc.).</LI>
        <LI><strong>3.</strong> When someone clicks the link, they're redirected to Hudby's signup page with your affiliate code attached.</LI>
        <LI><strong>4.</strong> When they sign up and make a purchase, the attribution is recorded.</LI>
        <LI><strong>5.</strong> You earn 50% of their payment, recurring for the life of their subscription.</LI>
      </UL>

      <H2 id="creating-links">Creating affiliate links</H2>
      <P>
        On the Affiliate page, you can create short links that redirect to your Whop affiliate
        destination. Each link has:
      </P>
      <UL>
        <LI><strong>A short code</strong> — The unique part of the URL (e.g. <InlineCode>/r/abc123</InlineCode>).</LI>
        <LI><strong>A label</strong> — An optional name to help you organize links (e.g. "Twitter bio", "YouTube description").</LI>
        <LI><strong>A destination URL</strong> — The Whop affiliate link the short link redirects to.</LI>
      </UL>
      <P>
        Short links use the format <InlineCode>https://your-app-domain/r/your-code</InlineCode> and work
        even for logged-out users.
      </P>

      <H2 id="tracking">Tracking signups</H2>
      <P>
        The Affiliate page shows:
      </P>
      <UL>
        <LI><strong>Signups</strong> — Users who signed up through your affiliate links, with the date and referring link.</LI>
        <LI><strong>Clicks</strong> — Total clicks on your short links, with country and device information.</LI>
      </UL>
      <P>
        Attribution is automatic — when a user clicks your short link and then signs up, the
        affiliation is recorded in the system.
      </P>

      <H2 id="dashboard">Whop dashboard</H2>
      <P>
        Your affiliate earnings and detailed analytics are managed through the Whop affiliate
        dashboard. The Affiliate page includes a link to open the Whop dashboard in a new tab, where
        you can see:
      </P>
      <UL>
        <LI>Total earnings and pending payouts</LI>
        <LI>Per-referral breakdown</LI>
        <LI>Conversion rates</LI>
        <LI>Recurring commission details</LI>
      </UL>

      <H2 id="payouts">Payouts</H2>
      <P>
        Payouts are processed through Whop. The Affiliate page includes a link to the Whop payouts
        page where you can withdraw your earnings. Payout methods and schedules are managed by Whop
        directly.
      </P>
      <Callout type="info" title="Affiliate configuration">
        The base referral URL, dashboard URL, and payouts URL are configured by admins in the
        PlatformSettings. If these links aren't set up, contact the workspace admin.
      </Callout>
    </DocsPage>
  );
}