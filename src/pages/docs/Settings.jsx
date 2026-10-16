import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "profile", title: "Profile" },
  { id: "model", title: "Default model" },
  { id: "language", title: "Language" },
  { id: "theme", title: "Theme" },
  { id: "notifications", title: "Notifications" },
  { id: "account", title: "Account management" },
];

export default function Settings() {
  return (
    <DocsPage
      title="Settings"
      description="Manage your profile, default model, language, theme, notification preferences, and account."
      category="Account"
      slug="settings"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        The Settings page lets you configure your Hudby experience. Changes are saved automatically
        and apply across all your devices.
      </P>

      <H2 id="profile">Profile</H2>
      <UL>
        <LI><strong>Display name</strong> — The name shown on your account. This is visible to you and admins.</LI>
        <LI><strong>Email</strong> — Your login email. This cannot be changed from the settings page.</LI>
      </UL>

      <H2 id="model">Default model</H2>
      <P>
        Set the model that's selected by default when you start a new chat or open the Code Builder.
        Choose between Flash (fast, everyday) and Pro (deeper reasoning). You can still switch models
        per-message in the composer.
      </P>
      <P>
        See <a href="/docs/models" className="text-[var(--hudby-accent)] underline">Models</a> for details on each model.
      </P>

      <H2 id="language">Language</H2>
      <P>
        Hudby supports two layers of language control:
      </P>
      <H3>Response language</H3>
      <P>
        Controls what language the AI responds in. Options include:
      </P>
      <UL>
        <LI><strong>Auto</strong> — The AI responds in whatever language you write in.</LI>
        <LI><strong>Specific language</strong> — The AI always responds in the selected language (e.g. Spanish, French, Japanese), regardless of what you write.</LI>
      </UL>
      <H3>Interface language</H3>
      <P>
        The Hudby interface itself can be translated. When you select an interface language, Hudby
        translates all UI text once using AI and caches the translation in your browser. This means
        the first time you switch languages there's a brief delay, but subsequent switches are instant.
      </P>
      <Callout type="info" title="Language detection">
        When set to Auto, the AI detects the language from your message and responds accordingly.
        This works for most languages — just write naturally.
      </Callout>

      <H2 id="theme">Theme</H2>
      <P>Hudby supports three theme modes:</P>
      <UL>
        <LI><strong>Dark</strong> — Always use the dark theme (default).</LI>
        <LI><strong>Light</strong> — Always use the light theme.</LI>
        <LI><strong>System</strong> — Follow your operating system's preference. Automatically switches when your OS theme changes.</LI>
      </UL>

      <H2 id="notifications">Notifications</H2>
      <P>Control which email notifications you receive:</P>
      <UL>
        <LI><strong>Email notifications</strong> — Master toggle for all email notifications.</LI>
        <LI><strong>Low balance alerts</strong> — Email when your wallet falls below the threshold (default: $1.00).</LI>
        <LI><strong>Usage alerts</strong> — Email about unusual usage patterns.</LI>
      </UL>

      <H2 id="account">Account management</H2>
      <H3>Deleting your account</H3>
      <P>
        You can delete your account from the Settings page. Account deletion is permanent and
        removes your data. If you have an active recurring subscription, it will be cancelled.
      </P>
      <Callout type="warning" title="Account deletion is permanent">
        Deleting your account removes your conversations, bots, API keys, and wallet. This cannot be
        undone. If you just want to stop using Hudby, consider simply logging out instead.
      </Callout>
      <H3>Connected connectors</H3>
      <P>
        The Settings page also shows your connected connectors, where you can manage or revoke access
        to external services. See <a href="/docs/connectors" className="text-[var(--hudby-accent)] underline">Connectors</a>.
      </P>
    </DocsPage>
  );
}