import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { getLanguage, subscribeLanguage, loadLanguage } from "./languageStore";
import { CATALOG } from "./connectorCatalog";

// Base English UI strings. Keys are stable identifiers used across the app.
// When the user picks a language, these are translated once via the
// `translateUi` backend function and cached in localStorage per language.
export const STRINGS = {
  "nav.chat": "Chat",
  "nav.bots": "Bots",
  "nav.apiKeys": "API Keys",
  "nav.connectors": "Connectors",
  "nav.code": "Code",
  "nav.admin": "Admin",
  "nav.billing": "Billing",
  "nav.affiliate": "Affiliate",
  "nav.settings": "Settings",
  "nav.docs": "Docs",

  "chat.welcome": "Welcome! I'm Hudby",
  "chat.title": "How Can I Assist You?",
  "chat.placeholderNew": "Ask AI anything or write your request...",
  "chat.placeholderReply": "Reply to Hudby...",
  "chat.outOfCredits": "You're out of credits",
  "chat.buyCredits": "Buy credits",
  "chat.copy": "Copy",
  "chat.copied": "Copied",
  "chat.tryAgain": "Try again",
  "chat.needsApproval": "— needs approval",
  "chat.approved": "— approved",
  "chat.denied": "— denied",

  "composer.disclaimer": "Hudby can make mistakes. Verify important information.",
  "model.flash.desc": "Fast & balanced for everyday tasks",
  "model.pro.desc": "Most capable, deeper reasoning",

  "sidebar.new": "New",
  "sidebar.search": "Search",
  "sidebar.pinned": "Pinned",
  "sidebar.projects": "Projects",
  "sidebar.today": "Today",
  "sidebar.yesterday": "Yesterday",
  "sidebar.earlier": "Earlier",
  "sidebar.noChats": "No conversations yet.\nStart a new chat to begin.",
  "sidebar.newChat": "New chat",
  "sidebar.more": "More",
  "sidebar.pin": "Pin chat",
  "sidebar.unpin": "Unpin chat",
  "sidebar.editTitle": "Edit title",
  "sidebar.addToProject": "Add to project",
  "sidebar.removeFromProject": "Remove from project",
  "sidebar.deleteChat": "Delete chat",
  "sidebar.back": "‹ Back",
  "sidebar.projectName": "Project name",
  "sidebar.add": "Add",

  // ── Code page ──
  "code.chat": "Chat",
  "code.preview": "Preview",
  "code.code": "Code",

  // ── Bots page ──
  "bots.search": "Search bots",
  "bots.discover": "Discover",
  "bots.yourBots": "Your bots",
  "bots.liked": "Liked",
  "bots.allTime": "All time",
  "bots.thisWeek": "This week",
  "bots.today": "Today",
  "bots.createBot": "Create bot",
  "bots.createFirst": "Create your first bot",
  "bots.createFirstDesc": "Build a custom AI assistant with custom instructions, knowledge, and personality.",
  "bots.noLiked": "No liked bots yet",
  "bots.noLikedDesc": "Tap the heart on a bot in Discover to save it here.",
  "bots.noPublic": "No public bots yet",
  "bots.noPublicDesc": "Be the first to share a bot with the community.",
  "bots.noResults": "No bots found",
  "bots.deleteTitle": "Delete",
  "bots.deleteConfirm": "This will permanently delete the bot and all its votes. This cannot be undone.",
  "bots.cancel": "Cancel",
  "bots.delete": "Delete",

  // ── Settings page ──
  "settings.title": "Settings",
  "settings.subtitle": "Manage your credits, billing, and account",
  "settings.creditBalance": "Credit Balance",
  "settings.creditsRemaining": "credits remaining",
  "settings.used": "Used",
  "settings.added": "Added",
  "settings.lowBalance": "Low balance",
  "settings.lowBalanceDesc": "Add credits to keep your requests flowing.",
  "settings.billingPurchases": "Billing & Purchases",
  "settings.billingDesc": "View your payment history, receipts, and manage subscriptions",
  "settings.billingBody": "Your purchases and billing are managed securely through Whop. Visit your billing portal to view past payments, download receipts, and manage your subscriptions.",
  "settings.viewBilling": "View Billing Portal",
  "settings.billingHint": "Opens your personal Whop billing page in a new tab",
  "settings.documentation": "Documentation",
  "settings.docsDesc": "Link projects the AI can read during your chats",

  // ── Billing page ──
  "billing.title": "Billing",
  "billing.subtitle": "Manage your credits and payment history",
  "billing.currentBalance": "Current Balance",
  "billing.credits": "credits",
  "billing.purchaseCredits": "Purchase Credits",
  "billing.purchaseDesc": "$1 = 1 credit. You're charged 10× the actual AI cost per request, so credits last longer with shorter messages.",
  "billing.amount": "Amount",
  "billing.billingFrequency": "Billing Frequency",
  "billing.oneTime": "One-time",
  "billing.weekly": "Weekly",
  "billing.monthly": "Monthly",
  "billing.annual": "Annual",
  "billing.recurringHint": "Credits are awarded after each successful recurring payment.",
  "billing.youReceive": "You'll receive",
  "billing.totalCharge": "Total charge",
  "billing.frequency": "Frequency",
  "billing.checkout": "Checkout",
  "billing.creatingCheckout": "Creating checkout...",
  "billing.amountError": "Amount must be between $5 and $2,000",
  "billing.transactionHistory": "Transaction History",
  "billing.noTransactions": "No transactions yet",
  "billing.noTransactionsDesc": "Purchase credits to get started",
  "billing.paymentReceived": "Payment received",
  "billing.paymentReceivedDesc": "Your balance is being updated. This may take a few seconds.",
  "billing.completePayment": "Complete your payment",
  "billing.ivePaid": "I've paid",

  // ── API Keys page ──
  "apiKeys.title": "API Keys",
  "apiKeys.subtitle": "Create keys to use the Hudby API in your applications",
  "apiKeys.createKey": "Create Key",
  "apiKeys.apiRequests": "API Requests",
  "apiKeys.activeKeys": "Active Keys",
  "apiKeys.totalKeys": "Total Keys",
  "apiKeys.name": "Name",
  "apiKeys.model": "Model",
  "apiKeys.bot": "Bot",
  "apiKeys.status": "Status",
  "apiKeys.requests": "Reqs",
  "apiKeys.noKeys": "No API keys yet",
  "apiKeys.noKeysDesc": "Create your first API key to start using the Hudby API.",
  "apiKeys.createFirst": "Create your first API key",
  "apiKeys.usingApi": "Using your API",
  "apiKeys.createNew": "Create new API key",
  "apiKeys.createNewDesc": "Configure your key, then use it to call the Hudby API.",
  "apiKeys.keyName": "Key name",
  "apiKeys.keyNamePlaceholder": "e.g. Production server",
  "apiKeys.botOptional": "Bot (optional)",
  "apiKeys.botHint": "Attach a bot to give this key a custom personality and knowledge base.",
  "apiKeys.languageOptional": "Response Language (optional)",
  "apiKeys.languageHint": "AI responses will be in this language. Leave as Auto to let the model decide.",
  "apiKeys.cancel": "Cancel",
  "apiKeys.keyCreated": "API key created",
  "apiKeys.copyWarning": "Copy your key now. For security, it won't be shown again.",
  "apiKeys.done": "Done",
  "apiKeys.revokeKey": "Revoke API key",
  "apiKeys.revokeConfirm": "Revoking",
  "apiKeys.revokeWarning": "will immediately disable it. Any applications using this key will stop working. This cannot be undone.",
  "apiKeys.revoke": "Revoke key",
  "apiKeys.active": "Active",
  "apiKeys.revoked": "Revoked",
  "apiKeys.expired": "Expired",

  // ── Connectors page ──
  "connectors.title": "Connectors",
  "connectors.subtitle": "Connect external services to your AI — tools are available in chat automatically",
  "connectors.search": "Search integrations...",
  "connectors.addYourOwn": "Add your own",
  "connectors.loading": "Loading connectors...",
  "connectors.discover": "Discover",
  "connectors.yours": "Yours",
  "connectors.noResults": "No integrations match your search",
  "connectors.addCustom": "Add custom connector",
  "connectors.addCustomDesc": "Connect any MCP server with an access token or OAuth",
  "connectors.noConnectors": "No connectors yet",
  "connectors.noConnectorsDesc": "Browse the Discover tab to connect your first integration",
  "connectors.completingAuth": "Completing authorization",
  "connectors.connectingAccount": "Connecting your account securely...",
  "connectors.connected": "Connected",
  "connectors.connectionFailed": "Connection failed",

  // ── Connector card ──
  "connector.connected": "Connected",
  "connector.error": "Error",
  "connector.expired": "Expired",
  "connector.pending": "Pending",
  "connector.notConnected": "Not connected",
  "connector.customMcp": "Custom MCP connector",
  "connector.tools": "tools",
  "connector.permissions": "Permissions:",

  // ── Affiliate page ──
  "affiliate.loadingPortal": "Loading your portal…",
  "affiliate.partnerProgram": "Partner Program",
  "affiliate.title": "Earn 50% recurring commission for life",
  "affiliate.description": "Refer creators to Hudby and earn half of every payment they make — forever. A 30-day cookie window means if they purchase within that first 30 days, you get 50% of their price on all future credit purchases.",
  "affiliate.perk50": "50% recurring",
  "affiliate.perk30Day": "30-day cookie",
  "affiliate.perkLifetime": "Lifetime payout",
  "affiliate.continueWhop": "Continue with Whop",
  "affiliate.redirecting": "Redirecting…",
  "affiliate.signinHint": "You'll sign in with Whop to get your unique referral link.",
  "affiliate.hello": "Hello",
  "affiliate.welcomePortal": "Welcome to the affiliate program",
  "affiliate.signOut": "Sign out of Whop",
  "affiliate.howManyConverted": "How many converted?",
  "affiliate.seeConversions": "See conversions and payouts in your Whop affiliate dashboard.",
  "affiliate.dashboard": "Dashboard",
  "affiliate.collectPayouts": "Collect payouts",
  "affiliate.error": "Something went wrong",
  "affiliate.backToSignin": "Back to sign in",
  "affiliate.notConfigured": "Affiliate program is not configured yet. Please check back shortly.",
  "affiliate.failedLoad": "Failed to load your portal.",
  "affiliate.somethingWentWrong": "Something went wrong.",

  // ── Home suggestion cards ──
  "suggest.todo": "Write a todo list for my day",
  "suggest.reply": "Draft a thoughtful reply to a friend",
  "suggest.explain": "Explain a tricky concept simply",

  // ── Code page: chat panel ──
  "code.welcomeHudby": "Welcome! I'm Hudby",
  "code.completeSetup": "Complete setup first",
  "code.whatToBuild": "What should we build?",
  "code.toStartBuilding": "to start building apps",
  "code.describeBuild": "Describe what you want to build...",
  "code.connectToStart": "Connect services to start building...",
  "code.builderHint": "Hudby builds real apps in your GitHub, deployed to your hosting provider.",
  "code.continue": "Continue",

  // ── Code page: mode chat ──
  "code.writePureCode": "Write pure code",
  "code.codeModeHint": "Describe what you want and I'll write the code. Preview it live, edit it, and ask me to fix anything.",
  "code.writingCode": "Writing code...",
  "code.pureCodeHint": "Pure code mode — no deployment, just write and preview.",
  "code.tryAgain": "Try again",

  // ── Code page: preview panel ──
  "code.buildingApp": "Building your app",
  "code.working": "Working...",
  "code.planningArch": "Planning architecture",
  "code.creatingRepo": "Creating repository",
  "code.generatingFiles": "Generating files",
  "code.deployingHosting": "Deploying to hosting",
  "code.done": "Done",
  "code.deploymentFailed": "Deployment failed",
  "code.deploymentError": "Something went wrong during the build or deployment. Check the chat panel for details.",
  "code.viewRepo": "View repository",
  "code.cantDisplay": "Can't display preview inline",
  "code.cantDisplayDesc": "This site's security settings prevent it from being embedded. Open it in a new tab instead.",
  "code.openSite": "Open site",
  "code.waitingUrl": "Waiting for deployment URL...",
  "code.live": "Live",
  "code.refreshPreview": "Refresh preview",
  "code.openNewTab": "Open in new tab",

  // ── Code page: onboarding ──
  "code.readyToBuild": "Ready to build",
  "code.readyDesc": "Your services are connected. Describe what you want to build in the chat panel and Hudby will create a GitHub repository, generate your application, and deploy it live.",
  "code.githubRepo": "GitHub repo",
  "code.autoDeploy": "Auto-deploy",
  "code.liveUrl": "Live URL",
  "code.chooseHosting": "Choose your hosting provider",
  "code.completeSetupToStart": "Complete setup to start building",
  "code.chooseHostingDesc": "Select where you want your projects deployed. You can connect a provider if you haven't already.",
  "code.connectGithubDesc": "Connect GitHub so Hudby can create repositories and deploy your apps.",
  "code.step1": "STEP 1",
  "code.step2": "Step 2",
  "code.githubConnected": "GITHUB CONNECTED",
  "code.connectGithub": "Connect GitHub",
  "code.connectGithubDesc2": "Hudby creates a repository in your GitHub account to store your project's code.",
  "code.needOtherServices": "Need other services? Browse 200+ connectors from the Connectors menu above.",

  // ── Code page: suggestions ──
  "code.suggest.ecommerce": "E-commerce store",
  "code.suggest.ecommercePrompt": "Build a modern e-commerce store with product listings, a shopping cart, and Stripe checkout.",
  "code.suggest.analytics": "Analytics dashboard",
  "code.suggest.analyticsPrompt": "Create an analytics dashboard with charts, KPI cards, and a data table using Recharts.",
  "code.suggest.blog": "Blog platform",
  "code.suggest.blogPrompt": "Build a blog platform with article listings, individual post pages, and a clean reading experience.",
  "code.suggest.booking": "Booking app",
  "code.suggest.bookingPrompt": "Create a booking app with a calendar view, time slot selection, and a confirmation flow.",
};

const CACHE_KEY = "hudby_i18n_cache";

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
}
function writeCache(c) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch {} }

let currentDict = {};
let currentLang = "";
let fetching = false;
let fetchingLang = "";
let translating = false;
const listeners = new Set();
const translatingListeners = new Set();

function isPlainEnglish(lang) {
  return !lang || lang === "Auto" || lang === "English";
}

function applyLang(lang) {
  currentLang = lang || "";
  if (isPlainEnglish(currentLang)) {
    currentDict = {};
    listeners.forEach((l) => l());
    return;
  }
  const cache = readCache();
  const cached = cache[currentLang];
  // Only use cache if it has actual translations — an empty object means a
  // previous fetch failed and cached nothing; don't let it block re-fetching.
  if (cached && Object.keys(cached).length > 0) {
    currentDict = cached;
    listeners.forEach((l) => l());
    return;
  }
  // If a fetch is in progress for a DIFFERENT language, cancel its relevance:
  // we track the target language so the stale fetch won't overwrite currentDict.
  if (fetching && fetchingLang === currentLang) return;
  fetching = true;
  fetchingLang = currentLang;
  translating = true;
  translatingListeners.forEach((l) => l(true));
  const targetLang = currentLang;
  base44.functions.invoke("translateUi", { language: targetLang, strings: STRINGS })
    .then((res) => {
      // Ignore stale responses from a previous language selection.
      if (fetchingLang !== targetLang) return;
      const t = res?.data?.translations;
      if (t && typeof t === "object" && Object.keys(t).length > 0) {
        currentDict = t;
        const c = readCache();
        c[targetLang] = t;
        writeCache(c);
        listeners.forEach((l) => l());
      }
    })
    .catch(() => {})
    .finally(() => {
      if (fetchingLang === targetLang) {
        fetching = false;
        fetchingLang = "";
      }
      translating = false;
      translatingListeners.forEach((l) => l(false));
    });
}

export function useTranslating() {
  const [isTranslating, setTranslating] = useState(translating);
  useEffect(() => {
    const u = (v) => setTranslating(v);
    translatingListeners.add(u);
    return () => translatingListeners.delete(u);
  }, []);
  return isTranslating;
}

// One-time cleanup: remove any empty cached translations from previous failed
// fetches, so those languages get re-fetched instead of permanently stuck on English.
function purgeEmptyCache() {
  let changed = false;
  const c = readCache();
  for (const lang of Object.keys(c)) {
    if (!c[lang] || Object.keys(c[lang]).length === 0) { delete c[lang]; changed = true; }
  }
  if (changed) writeCache(c);
  const cc = readCatalogCache();
  let changed2 = false;
  for (const lang of Object.keys(cc)) {
    if (!cc[lang] || Object.keys(cc[lang]).length === 0) { delete cc[lang]; changed2 = true; }
  }
  if (changed2) writeCatalogCache(cc);
}

let initialized = false;
export function initI18n() {
  if (initialized) return;
  initialized = true;
  purgeEmptyCache();
  loadLanguage();
  applyLang(getLanguage());
  subscribeLanguage((lang) => applyLang(lang));
}

export function useT() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const u = () => setTick((t) => t + 1);
    listeners.add(u);
    return () => listeners.delete(u);
  }, []);
  return (key) => currentDict[key] || STRINGS[key] || key;
}

// ── Catalog (connector descriptions) translation ──
// Lazily translates all CATALOG descriptions when a non-English language is active.
// Cached separately under "hudby_catalog_i18n_cache" so it doesn't block UI string translation.
const CATALOG_CACHE_KEY = "hudby_catalog_i18n_cache";
let catalogDict = {};
let catalogLang = "";
let catalogFetching = false;
let catalogFetchingLang = "";
const catalogListeners = new Set();

function readCatalogCache() {
  try { return JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY) || "{}"); } catch { return {}; }
}
function writeCatalogCache(c) { try { localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(c)); } catch {} }

// Build a {description: description} dict from the CATALOG for translation.
function getCatalogStrings() {
  const out = {};
  CATALOG.forEach((p) => { if (p.description) out[p.description] = p.description; });
  return out;
}

function applyCatalogLang(lang) {
  catalogLang = lang || "";
  if (isPlainEnglish(catalogLang)) {
    catalogDict = {};
    catalogListeners.forEach((l) => l());
    return;
  }
  const cache = readCatalogCache();
  const cached = cache[catalogLang];
  if (cached && Object.keys(cached).length > 0) {
    catalogDict = cached;
    catalogListeners.forEach((l) => l());
    return;
  }
  if (catalogFetching && catalogFetchingLang === catalogLang) return;
  catalogFetching = true;
  catalogFetchingLang = catalogLang;
  const targetLang = catalogLang;
  base44.functions.invoke("translateUi", { language: targetLang, strings: getCatalogStrings() })
    .then((res) => {
      if (catalogFetchingLang !== targetLang) return;
      const t = res?.data?.translations;
      if (t && typeof t === "object" && Object.keys(t).length > 0) {
        catalogDict = t;
        const c = readCatalogCache();
        c[targetLang] = t;
        writeCatalogCache(c);
        catalogListeners.forEach((l) => l());
      }
    })
    .catch(() => {})
    .finally(() => {
      if (catalogFetchingLang === targetLang) {
        catalogFetching = false;
        catalogFetchingLang = "";
      }
    });
}

// Returns a function that translates a connector description string.
export function useCatalogDict() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const u = () => setTick((t) => t + 1);
    catalogListeners.add(u);
    return () => catalogListeners.delete(u);
  }, []);
  useEffect(() => {
    applyCatalogLang(getLanguage());
    return subscribeLanguage(applyCatalogLang);
  }, []);
  return (text) => catalogDict[text] || text;
}