export default function CookiesContent() {
  return (
    <div className="space-y-6 text-[14px] leading-relaxed hudby-text">
      <h2 className="hudby-text-bright text-[20px] font-semibold">Cookie Policy</h2>
      <p className="hudby-muted">Last updated: October 13, 2026</p>

      <Section title="1. What Are Cookies">
        Cookies are small text files placed on your device when you visit a website.
        They are widely used to make websites work efficiently and to provide
        information to site owners. Hudby uses cookies and similar technologies
        (such as local storage) for authentication, session management, and
        analytics.
      </Section>

      <Section title="2. Types of Cookies We Use">
        <ul className="ml-4 list-disc space-y-1.5">
          <li><strong className="hudby-text-bright">Essential cookies:</strong> Required for authentication and session management. Without these, the Service cannot function.</li>
          <li><strong className="hudby-text-bright">Preference cookies:</strong> Remember your theme (dark/light), language, and other display preferences.</li>
          <li><strong className="hudby-text-bright">Analytics cookies:</strong> Help us understand how visitors use the Service so we can improve it.</li>
          <li><strong className="hudby-text-bright">Third-party cookies:</strong> Set by our payment provider (Whop) and AI model provider (DeepSeek) when you interact with their services.</li>
        </ul>
      </Section>

      <Section title="3. Managing Cookies">
        You can control and delete cookies through your browser settings. Each
        browser has a different method for managing cookies. Disabling essential
        cookies may prevent you from logging in or using the Service. You can
        delete cookies that are already on your device, and most browsers allow
        you to block cookies from being set.
      </Section>

      <Section title="4. Local Storage">
        In addition to cookies, we use browser local storage to cache UI
        translations, theme preferences, and language settings. This data is stored
        on your device and is not transmitted to our servers. You can clear local
        storage through your browser settings.
      </Section>

      <Section title="5. Third-Party Cookies">
        Our payment provider (Whop) may set cookies during the checkout process.
        Our AI model provider (DeepSeek) does not set cookies directly, but your
        requests are processed through their API. Third-party analytics services
        may set cookies to track usage patterns. We do not control how
        third-party services use cookies.
      </Section>

      <Section title="6. Changes to This Policy">
        We may update this Cookie Policy from time to time. Material changes will
        be notified through the Service. Your continued use of the Service after
        changes take effect constitutes your acceptance of the updated policy.
      </Section>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h3 className="hudby-text-bright mb-2 text-[15px] font-semibold">{title}</h3>
      <div className="hudby-text">{children}</div>
    </div>
  );
}