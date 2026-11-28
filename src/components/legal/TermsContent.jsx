import { useEffect } from "react";

export default function TermsContent() {
  return (
    <div className="hudby-legal-document space-y-6 text-[14px] leading-relaxed hudby-text">
      <h2 className="hudby-text-bright text-[20px] font-semibold">Terms of Service</h2>
      <p className="hudby-muted">Last updated: October 13, 2026</p>

      <Section title="1. Acceptance of Terms">
        By accessing or using Hudby (the "Service"), operated at hudby.io (the "Platform"),
        you agree to be bound by these Terms of Service ("Terms"). If you do not agree to
        these Terms, you must not access or use the Service. Your use of the Service
        constitutes your acceptance of these Terms in their entirety.
      </Section>

      <Section title="2. Description of Service">
        Hudby is an AI-powered platform that enables users to build, deploy, and host web
        applications through conversational AI interactions. The Service includes code
        generation, project management, deployment to third-party hosting providers,
        API access, and integration with external services. We reserve the right to
        modify, suspend, or discontinue any feature of the Service at any time without
        prior notice.
      </Section>

      <Section title="3. Account Registration and Security">
        You must provide accurate and complete information when creating an account. You
        are solely responsible for maintaining the confidentiality of your account
        credentials and for all activities that occur under your account. You agree to
        notify us immediately of any unauthorized use of your account. We are not liable
        for any loss or damage arising from unauthorized access to your account.
      </Section>

      <Section title="4. Acceptable Use Policy">
        You agree not to: (a) use the Service for any unlawful purpose; (b) generate,
        store, or distribute content that is illegal, harmful, threatening, abusive,
        harassing, defamatory, or otherwise objectionable; (c) attempt to gain
        unauthorized access to any portion of the Service; (d) interfere with or disrupt
        the Service or servers; (e) use the Service to develop malware, phishing tools,
        or other malicious software; (f) reverse engineer, decompile, or disassemble any
        part of the Service; (g) use the Service to infringe upon the intellectual
        property rights of others; or (h) use the Service in any manner that could damage,
        disable, overburden, or impair the Service.
      </Section>

      <Section title="5. Credits, Payment, and Billing">
        The Service operates on a credit-based system. You purchase credits that are
        consumed when using AI features. Credits are charged based on the actual
        computational cost multiplied by a platform-determined multiplier. All purchases
        are processed through our payment provider (Whop). Credits are non-refundable
        except where required by law. We reserve the right to change pricing and credit
        rates at any time. Recurring subscription charges will continue until you cancel
        through your billing portal.
      </Section>

      <Section title="5a. No-Refund Policy">
        All purchases of credits and subscriptions on the Service are final and
        non-refundable. You acknowledge and agree that once a payment is processed, you
        will not receive a refund, credit, or chargeback for any reason, including but not
        limited to: unused credits remaining in your account, dissatisfaction with
        AI-generated content, accidental purchases, or discontinued use of the Service.
        This policy applies to both one-time credit purchases and recurring subscription
        payments. If you have an active recurring subscription, you are responsible for
        cancelling it through your billing portal before deleting your account; deleting
        your account does not automatically cancel active subscriptions, and you may
        continue to be charged until you cancel. Chargebacks initiated in violation of
        this policy may result in immediate account suspension. Where required by
        applicable law, you may be entitled to a refund as specified by that law; nothing
        in this section limits any statutory rights you may have.
      </Section>

      <Section title="6. AI-Generated Content Disclaimer">
        The Service uses artificial intelligence to generate code, text, and other
        content. AI-generated content may contain errors, bugs, or security
        vulnerabilities. You are solely responsible for reviewing, testing, and
        validating all AI-generated content before deploying it. We do not guarantee
        the accuracy, reliability, or fitness for any particular purpose of AI-generated
        content. You assume all risk associated with using AI-generated content.
      </Section>

      <Section title="7. Intellectual Property">
        You retain ownership of all content you create using the Service, including
        generated code and projects. We retain all rights to the Service itself,
        including its design, features, and underlying technology. You grant us a
        worldwide, non-exclusive license to process your content through AI models for
        the purpose of providing the Service.
      </Section>

      <Section title="8. Third-Party Services">
        The Service integrates with third-party providers including GitHub, Netlify,
        Cloudflare, and others. Your use of these third-party services is subject to
        their respective terms and privacy policies. We are not responsible for the
        actions or policies of third-party services.
      </Section>

      <Section title="9. Limitation of Liability">
        To the maximum extent permitted by law, Hudby and its operators shall not be
        liable for any indirect, incidental, special, consequential, or punitive
        damages, including but not limited to loss of profits, data, or goodwill,
        arising from your use of or inability to use the Service. Our total liability
        for any claim shall not exceed the amount you paid to us in the thirty (30) days
        preceding the claim.
      </Section>

      <Section title="10. Termination">
        We may suspend or terminate your account at any time, with or without cause,
        and without prior notice. Upon termination, your right to use the Service ceases
        immediately. You may delete your account and personal data at any time through
        your account settings. Provisions that by their nature should survive termination
        shall remain in effect.
      </Section>

      <Section title="11. Governing Law">
        These Terms shall be governed by and construed in accordance with applicable
        law, without regard to conflict of law principles. Any disputes arising from
        these Terms or the Service shall be resolved through binding arbitration or in
        the appropriate courts.
      </Section>

      <Section title="12. Changes to Terms">
        We reserve the right to modify these Terms at any time. Material changes will
        be notified through the Service or by email. Your continued use of the Service
        after changes take effect constitutes your acceptance of the updated Terms.
      </Section>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h3 className="hudby-text-bright mb-2 text-[15px] font-semibold">{title}</h3>
      <p className="hudby-text">{children}</p>
    </div>
  );
}