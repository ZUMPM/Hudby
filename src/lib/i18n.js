import { useEffect, useSyncExternalStore } from "react";
import { getLanguage, subscribeLanguage, loadLanguage } from "@/lib/languageStore";
import { CATALOG } from "@/lib/connectorCatalog";
import createTranslationStore from "@/lib/translationStore";

// Base English UI strings. Keys are stable identifiers used across the app.
// When the user picks a language, these are translated once via the
// `translateUi` backend function and cached in localStorage per language.
export const STRINGS = {
  "nav.chat": "Chat",
  "nav.bots": "Bots",
  "nav.library": "Library",
  "nav.apiKeys": "API Keys",
  "nav.connectors": "Connectors",
  "nav.code": "Code",
  "nav.video": "Video",
  "nav.voiceAudio": "Voice & Audio",
  "nav.image": "Image",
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

// A fresh cache format retires old entries that silently stored English fallbacks.
const uiStore = createTranslationStore(STRINGS, "hudby_i18n_cache_v2");
const catalogStrings = Object.fromEntries(CATALOG.filter((provider) => provider.description).map((provider) => [provider.description, provider.description]));
const catalogStore = createTranslationStore(catalogStrings, "hudby_catalog_i18n_cache_v2");
let catalogEnabled = false;
let unsubscribeLanguage = null;

function applyLanguage(language) {
  uiStore.select(language);
  if (catalogEnabled) catalogStore.select(language);
}

export function initI18n() {
  if (!unsubscribeLanguage) unsubscribeLanguage = subscribeLanguage(applyLanguage);
  applyLanguage(getLanguage());
  loadLanguage();
  return () => {
    unsubscribeLanguage?.();
    unsubscribeLanguage = null;
  };
}

export function useT() {
  const { dictionary } = useSyncExternalStore(uiStore.subscribe, uiStore.getSnapshot);
  return (key) => dictionary[key] || STRINGS[key] || key;
}

export function useTranslationStatus() {
  const ui = useSyncExternalStore(uiStore.subscribe, uiStore.getSnapshot);
  const catalog = useSyncExternalStore(catalogStore.subscribe, catalogStore.getSnapshot);
  return { loading: ui.loading || catalog.loading, error: ui.error || catalog.error };
}

export function useTranslating() {
  return useTranslationStatus().loading;
}

export function retryTranslation() {
  applyLanguage(getLanguage());
}

export function useCatalogDict() {
  const { dictionary } = useSyncExternalStore(catalogStore.subscribe, catalogStore.getSnapshot);
  useEffect(() => {
    catalogEnabled = true;
    catalogStore.select(getLanguage());
  }, []);
  return (text) => dictionary[text] || text;
}