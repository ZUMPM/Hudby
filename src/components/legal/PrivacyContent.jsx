import { useState } from "react";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function PrivacyContent() {
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [done, setDone] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await base44.functions.invoke("adminAction", { action: "self_delete_data" });
      setDone(true);
      setTimeout(() => {
        base44.auth.logout();
        window.location.href = "/";
      }, 2000);
    } catch (e) {
      setDeleting(false);
      setShowConfirm(false);
    }
  };

  return (
    <div className="hudby-legal-document space-y-6 text-[14px] leading-relaxed hudby-text">
      <h2 className="hudby-text-bright text-[20px] font-semibold">Privacy Policy</h2>
      <p className="hudby-muted">Last updated: October 13, 2026</p>

      <Section title="1. Information We Collect">
        We collect the following types of information: (a) Account information: your
        email address and authentication credentials. (b) Usage data: your
        conversations, AI prompts and responses, generated code, and project data.
        (c) Payment information: transaction records and billing history processed
        through our payment provider. (d) Technical data: IP address, browser type,
        and device information. (e) Connector data: information from third-party
        services you connect, such as GitHub repositories and hosting providers.
      </Section>

      <Section title="2. How We Use Your Information">
        We use your information to: (a) provide and maintain the Service; (b) process
        AI requests and generate responses; (c) manage your account and process
        payments; (d) communicate with you about the Service; (e) monitor for abuse,
        fraud, and security issues; (f) improve and develop new features; and (g)
        comply with legal obligations.
      </Section>

      <Section title="3. Data Sharing">
        We do not sell your personal information. We share data with: (a) our AI
        model provider to process your AI requests; (b) payment processors (Whop)
        to handle transactions; (c) third-party services you explicitly connect
        (GitHub, Netlify, Cloudflare); and (d) law enforcement when required by law.
        We may share aggregate, anonymized data for analytics and business purposes.
      </Section>

      <Section title="4. Data Retention">
        We retain your personal data for as long as your account is active. When you
        delete your account, we remove your conversations, generated code, bot
        configurations, API keys, and connector connections. Payment records and
        usage records are retained for financial and legal compliance purposes.
        You may request deletion of your personal data at any time using the button
        below.
      </Section>

      <Section title="5. AI Processing">
        Your prompts and generated content are sent to our AI model provider's API
        for processing. The provider may retain data according to their own privacy
        policy. We do not control how third-party AI providers handle your data. Do
        not submit sensitive,
        confidential, or regulated information through the Service.
      </Section>

      <Section title="6. Cookies">
        We use cookies and similar technologies for authentication, session
        management, and analytics. See our Cookie Policy for details. You can manage
        cookie preferences through your browser settings.
      </Section>

      <Section title="7. Your Rights">
        You have the right to: (a) access your personal data; (b) request correction
        of inaccurate data; (c) request deletion of your personal data; (d) export
        your data; and (e) object to certain processing activities. To exercise these
        rights, use the "Delete Data" button below or contact us through the Service.
      </Section>

      <Section title="8. Children's Privacy">
        The Service is not intended for individuals under the age of 13. We do not
        knowingly collect personal information from children. If you believe we have
        collected information from a child, please contact us for immediate removal.
      </Section>

      <Section title="9. Data Security">
        We implement reasonable technical and organizational measures to protect your
        data, including encryption in transit and at rest. However, no method of
        transmission or storage is completely secure, and we cannot guarantee absolute
        security.
      </Section>

      <Section title="10. Changes to This Policy">
        We may update this Privacy Policy from time to time. Material changes will be
        notified through the Service or by email. Your continued use of the Service
        after changes take effect constitutes your acceptance of the updated policy.
      </Section>

      {/* Delete Data button */}
      <div className="mt-8 rounded-xl border p-5" style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.25)", background: "rgba(var(--hudby-danger-rgb),0.04)" }}>
        <h3 className="hudby-text-bright mb-2 text-[15px] font-semibold">Delete Your Data</h3>
        <p className="hudby-muted mb-4 text-[13px]">
          Permanently delete your account data — all conversations, generated code, bots,
          API keys, and connector connections. Payment and usage records are retained for
          compliance. This action cannot be undone.
        </p>
        {done ? (
          <div className="flex items-center gap-2 text-[13px]" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
            <AlertTriangle size={15} /> Your data has been deleted. Redirecting...
          </div>
        ) : showConfirm ? (
          <div className="flex items-center gap-3">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="flex items-center gap-2 rounded-lg bg-[rgb(var(--hudby-danger-rgb))] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50"
            >
              {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              Yes, delete everything
            </button>
            <button onClick={() => setShowConfirm(false)} className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium">
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowConfirm(true)}
            className="flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium transition-colors"
            style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.4)", color: "rgb(var(--hudby-danger-rgb))" }}
          >
            <Trash2 size={14} /> Delete my data
          </button>
        )}
      </div>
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