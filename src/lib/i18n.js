import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { getLanguage, subscribeLanguage, loadLanguage } from "./languageStore";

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

  "composer.disclaimer": "Echo AI can make mistakes. Verify important information.",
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
  "billing.daily": "Daily",
  "billing.monthly": "Monthly",
  "billing.annual": "Annual",
  "billing.recurringHint": "Credits are awarded after each successful recurring payment.",
  "billing.youReceive": "You'll receive",
  "billing.totalCharge": "Total charge",
  "billing.frequency": "Frequency",
  "billing.checkout": "Checkout",
  "billing.creatingCheckout": "Creating checkout...",
  "billing.amountError": "Amount must be between $1 and $2,000",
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
};

const CACHE_KEY = "hudby_i18n_cache";

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
}
function writeCache(c) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch {} }

let currentDict = {};
let currentLang = "";
let fetching = false;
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
  if (cache[currentLang]) {
    currentDict = cache[currentLang];
    listeners.forEach((l) => l());
    return;
  }
  if (fetching) return;
  fetching = true;
  translating = true;
  translatingListeners.forEach((l) => l(true));
  base44.functions.invoke("translateUi", { language: currentLang, strings: STRINGS })
    .then((res) => {
      const t = res?.data?.translations;
      if (t && typeof t === "object") {
        currentDict = t;
        const c = readCache();
        c[currentLang] = t;
        writeCache(c);
        listeners.forEach((l) => l());
      }
    })
    .catch(() => {})
    .finally(() => {
      fetching = false;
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

let initialized = false;
export function initI18n() {
  if (initialized) return;
  initialized = true;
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