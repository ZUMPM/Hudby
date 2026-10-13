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
};

const CACHE_KEY = "hudby_i18n_cache";

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
}
function writeCache(c) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch {} }

let currentDict = {};
let currentLang = "";
let fetching = false;
const listeners = new Set();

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
    .finally(() => { fetching = false; });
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