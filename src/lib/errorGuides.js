import { Cloud, Github, KeyRound, Clock, Wallet, Hammer, WifiOff, Bot, AlertTriangle, Scissors, Plug, Server } from "lucide-react";

// Premade, guided explanations for every error Hudby can show in a chat.
// Each guide says what happened, what the user must do (often outside Hudby), and offers the right buttons.

const CF_CREATE_PAGES = "https://dash.cloudflare.com/?to=/:account/workers-and-pages/create/pages";
const CF_WORKERS = "https://dash.cloudflare.com/?to=/:account/workers-and-pages";
const CONNECTORS = { label: "Open Connectors", to: "/connectors", primary: true };

export const ERROR_GUIDES = {
  cloudflare_git_setup: {
    icon: Cloud,
    title: "Link GitHub inside Cloudflare",
    summary: "Cloudflare doesn't see your GitHub account yet. Installing the app on GitHub alone isn't enough: Cloudflare only saves the link when you connect from its own dashboard.",
    steps: [
      "Open Cloudflare and pick \"Import an existing Git repository\" on the Pages tab.",
      "Click \"Connect GitHub\", approve it, and choose \"All repositories\".",
      "Once your GitHub account shows in Cloudflare's repository list you're done. You don't need to create a project there.",
      "Come back here and click Continue.",
    ],
    links: [{ label: "Open Cloudflare", href: CF_CREATE_PAGES, primary: true }],
    retry: true,
  },
  cloudflare_git_reinstall: {
    icon: Cloud,
    title: "Reset the Cloudflare and GitHub link",
    summary: "Cloudflare has a GitHub link saved, but it's broken on Cloudflare's side. A clean reconnect fixes it.",
    steps: [
      "On GitHub, uninstall \"Cloudflare Workers and Pages\" from Installed GitHub Apps.",
      "Revoke it under Authorized GitHub Apps.",
      "In Cloudflare, pick \"Import an existing Git repository\" and connect GitHub again with \"All repositories\".",
      "Come back here and click Continue.",
    ],
    links: [
      { label: "Installed apps", href: "https://github.com/settings/installations" },
      { label: "Authorized apps", href: "https://github.com/settings/apps/authorizations" },
      { label: "Open Cloudflare", href: CF_CREATE_PAGES, primary: true },
    ],
    retry: true,
  },
  github_reconnect: {
    icon: Github,
    title: "Reconnect GitHub",
    summary: "Hudby's saved GitHub sign-in stopped working, so it can't write to your repository.",
    steps: ["Open Connectors and reconnect GitHub.", "Come back and click Continue. Finished files are kept."],
    links: [CONNECTORS],
    retry: true,
  },
  netlify_reconnect: {
    icon: KeyRound,
    title: "Reconnect Netlify",
    summary: "Hudby's saved Netlify sign-in can't create or link projects anymore.",
    steps: ["Open Connectors and reconnect Netlify.", "Come back and click Continue."],
    links: [CONNECTORS],
    retry: true,
  },
  cloudflare_reconnect: {
    icon: KeyRound,
    title: "Reconnect Cloudflare",
    summary: "Hudby's saved Cloudflare sign-in can't create or link projects anymore.",
    steps: ["Open Connectors and reconnect Cloudflare.", "Come back and click Continue."],
    links: [CONNECTORS],
    retry: true,
  },
  needs_github: {
    icon: Github,
    title: "Connect GitHub to start",
    summary: "Webapp Builder creates a private repository for every app in your own GitHub account.",
    steps: ["Connect GitHub from the setup panel or the Connectors page, then send your message again."],
    links: [CONNECTORS],
  },
  needs_hosting: {
    icon: Server,
    title: "Connect a hosting provider",
    summary: "Your app needs somewhere to go live. Connect Netlify or Cloudflare.",
    steps: ["Connect a host from the setup panel or the Connectors page, then send your message again."],
    links: [CONNECTORS],
  },
  github_rate_limit: {
    icon: Clock,
    title: "GitHub needs a short break",
    summary: "GitHub limits how fast files can be written. Everything finished so far is saved.",
    steps: ["Wait about a minute for the limit to clear.", "Click Continue — it picks up right where it stopped."],
    retry: true,
  },
  netlify_build_minutes: {
    icon: Wallet,
    title: "Netlify is out of build minutes",
    summary: "Netlify skipped the build, which usually means this month's build minutes are used up.",
    steps: ["Open Netlify and check usage on your team's billing page.", "Upgrade or wait for the monthly reset, then click Continue."],
    links: [{ label: "Open Netlify", href: "https://app.netlify.com", primary: true }],
    retry: true,
  },
  netlify_build_failed: {
    icon: Hammer,
    title: "The Netlify build failed",
    summary: "Netlify received the code but couldn't build it.",
    steps: ["Open the deploy log in Netlify to see the exact error.", "Click Continue to retry, or paste the error here and Hudby will fix the code."],
    links: [{ label: "Open Netlify", href: "https://app.netlify.com", primary: true }],
    retry: true,
  },
  cloudflare_build_failed: {
    icon: Hammer,
    title: "The Cloudflare build failed",
    summary: "Cloudflare received the code but couldn't build it.",
    steps: ["Open the project in Cloudflare and check the build log.", "Click Continue to retry, or paste the error here and Hudby will fix the code."],
    links: [{ label: "Open Cloudflare", href: CF_WORKERS, primary: true }],
    retry: true,
  },
  insufficient_credits: {
    icon: Wallet,
    title: "You're out of credits",
    summary: "Add credits to keep chatting and building.",
    links: [{ label: "Add credits", to: "/billing", primary: true }],
    retry: true,
  },
  ai_too_long: {
    icon: Scissors,
    title: "The answer was too long",
    summary: "The AI hit its length limit and got cut off.",
    steps: ["Ask for a smaller piece, like one page or one component at a time."],
  },
  ai_unavailable: {
    icon: Bot,
    title: "The AI didn't respond",
    summary: "The model took too long or sent back something unreadable. This is usually temporary.",
    retry: true,
  },
  tool_failed: {
    icon: Plug,
    title: "A connector action failed",
    summary: "The connected app returned an error while running the action.",
    steps: [
      "Open Connectors and check this connector shows \"Connected\" under Yours.",
      "If it shows an error, click Disconnect, then Connect again and finish the sign-in.",
      "Make sure the account you signed in with can access what you asked for.",
      "Come back and ask again.",
    ],
    links: [CONNECTORS],
  },
  connector_signin: {
    icon: KeyRound,
    title: "Reconnect this connector",
    summary: "The connected app rejected Hudby's sign-in. It's missing, expired, or doesn't have permission.",
    steps: [
      "Open Connectors and find the connector under Yours.",
      "Click Disconnect, then Connect again and finish the sign-in.",
      "Approve every permission the app asks for, then come back and ask again.",
    ],
    links: [CONNECTORS],
  },
  network: {
    icon: WifiOff,
    title: "Connection lost",
    summary: "Couldn't reach Hudby. Check your internet connection.",
    retry: true,
  },
  generic: {
    icon: AlertTriangle,
    title: "Something went wrong",
    summary: "Hudby hit an unexpected error. The details are below.",
    retry: true,
  },
};

// Errors without a code (older messages, provider text) are matched by their wording.
const MATCHERS = [
  [/can't see your GitHub|not connected to your GitHub|8000011/i, "cloudflare_git_setup"],
  [/temporarily limiting requests|secondary rate limit/i, "github_rate_limit"],
  [/Connect your GitHub account first/i, "needs_github"],
  [/Connect (Netlify|Cloudflare) first/i, "needs_hosting"],
  [/GitHub rejected the saved sign-in|Connect GitHub first/i, "github_reconnect"],
  [/Netlify needs to be reconnected/i, "netlify_reconnect"],
  [/Cloudflare needs to be reconnected/i, "cloudflare_reconnect"],
  [/skipped the build|build minutes/i, "netlify_build_minutes"],
  [/Netlify build failed/i, "netlify_build_failed"],
  [/Cloudflare build failed/i, "cloudflare_build_failed"],
  [/out of credits|insufficient_credits|need credits/i, "insufficient_credits"],
  [/too long and got cut off/i, "ai_too_long"],
  [/DeepSeek|AI service is busy|reach the model|unreadable response|timed? ?out|aborted/i, "ai_unavailable"],
  [/Network Error|Failed to fetch/i, "network"],
];

const ALIASES = { cloudflare_setup: "cloudflare_git_setup" };

const SIGNIN_ERROR = /\b(401|403)\b|unauthori[sz]ed|forbidden|invalid[_ ]token|authenticat|sign[- ]?in|credential/i;

export function getErrorGuide(code, message = "") {
  let direct = ALIASES[code] || code;
  if (direct === "tool_failed" && SIGNIN_ERROR.test(message)) direct = "connector_signin";
  const key = ERROR_GUIDES[direct] ? direct : (MATCHERS.find(([re]) => re.test(message))?.[1] || "generic");
  return { key, ...ERROR_GUIDES[key] };
}