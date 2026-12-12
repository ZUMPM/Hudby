// Connectors page — browse one-click catalog, manage connections, handle OAuth callbacks
import { useState, useEffect, useCallback, useRef } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import { useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, Loader2, Check, AlertCircle, Plug, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CATALOG } from "@/lib/connectorCatalog";
import { BROAD_CONNECTOR_CATEGORIES, getBroadConnectorCategory } from "@/lib/connectorCategories";
import ConnectorCard from "@/components/connectors/ConnectorCard";
import ConnectorDetail from "@/components/connectors/ConnectorDetail";
import CustomConnectorModal from "@/components/connectors/CustomConnectorModal";
import ConnectorAuthModal from "@/components/connectors/ConnectorAuthModal";
import GlassButton from "@/components/connectors/GlassButton";
import { openAuthUrl, prepareAuthWindow, closeAuthWindow } from "@/lib/openAuthUrl";
import { useT } from "@/lib/i18n";
import "./AccountHub.css";

// The curated one-click catalog: exactly the connectors that were live and working.
// Any connector not in this set is hidden from Discover.
const ONE_CLICK_IDS = new Set([
  "sentry", "linear", "notion", "supabase", "neon", "cloudflare", "stripe", "huggingface",
  "atlassian", "zapier", "miro", "monday", "attio", "github", "netlify", "buildkite",
  "fireflies", "prisma", "amplitude", "clickup", "todoist", "airtable", "calendly", "cal",
  "tally", "jotform", "canva", "zendesk", "gitlab", "railway", "aws", "digitalocean",
  "grafana", "datadog", "posthog", "mixpanel", "resend", "customer-io", "klaviyo", "beehiiv",
  "wordpress", "contentful", "sanity", "webflow", "wix", "paypal", "polar", "plaid", "mercury",
  "coingecko", "cloudinary", "mongodb-atlas", "postman", "bitly", "outreach", "crossbeam",
  "datalayer", "remote-com", "datahub", "1lookup", "pulsapi", "revelica", "productboard",
  "youcan", "peak-pim", "suresend", "autopersonas", "youspot", "midlyr", "stremai", "canonical",
  "kamai", "100hires", "nahook", "contio", "waypoint", "memuron", "scriben", "helpdesky", "rizzness",
  "openrouter", "shopify", "google-bigquery",
  "microsoft-learn", "deepwiki", "context7", "firecrawl", "browserbase", "grep-app", "make", "yahoo-finance",
  "adsumo", "granola", "isonavigator", "ahrefs", "alltrails", "aws-marketplace", "coindesk", "crypto-com",
  "elevenlabs", "fellow", "guru", "hostinger", "incident-io", "katto", "polymarketscan", "twelvedata",
  "affiliatespy", "hunter", "indeed", "kleap", "meetkuro", "mailerlite", "memeswap", "openrevenue",
  "whop", "otter-ai", "audioscrape", "cortex-io", "dodopayments",
  "hive-intelligence", "instantdb", "jam", "peek", "turkishtechlab",
  "embedsocial", "peec", "mem-ai", "floot", "tamg-mcp", "flat-hunt",
  "similarweb",
  "wispr-flow",
  "tiktok-ads",
  "opus-pro",
  "windsor-ai",
  "pandadoc",
  "alphaxiv",
  "meltwater",
  "pylon",
  "v0",
  "evernote",
  "deel",
  "etoro",
  "felt",
  "razorpay",
  "seamless-ai",
  "rootly",
  "digits",
  "gocardless",
  "brand24",
  "roboflow",
  "kajabi",
  "llamaindex",
  "luminpdf",
  "planning-center",
  "angellist",
  "quicknode",
  "blazesql",
  "zocks",
  "chartmogul",
  "livestorm",
  "zillow",
  "cometchat",
  "definely",
  "tixel",
  "cloze",
  "hubstaff",
  "voluum",
  "bonsai",
  "sprites",
  "extend-ai",
  "bolna",
  "mollie",
  "chatbase",
  "agility-cms",
  "papermark",
  "belvo",
  "plotly",
  "higgsfield",
  "picsart",
  "runway",
  "finary",
  "slite",
  "seranking",
  "zernio",
  "jamie",
  "massive",
  "logrocket",
  "respond-io",
  "bubble",
  "hyros",
  "recruitcrm",
  "surferseo",
  "noibu",
  "brightlocal",
  "meetgeek",
  "unbounce",
  "supademo",
  "clickfunnels",
  "nifty",
  "icons8",
  "databox",
  "aweber",
  "superlist",
  "visible",
  "maze",
  "smartsuite",
  "spaceship",
  "nango",
  "mailersend",
  "textmagic",
  "zylo",
  "clerky",
  "bannerbear",
  "reftab",
  "consensus",
  "plaud",
  "mobbin",
  "lucid",
  "fullstory",
  "enterpret",
  "sonos",
  "brandfetch",
  "circleback",
  "agentmail",
  "honeycomb",
  "godaddy",
  "superhuman",
  "clickhouse",
  "raygun",
  "madgicx",
  "geckoboard",
  "dovetail",
  "flevy",
  "prefetch",
  "roadmaphero",
  "shipstar",
  "rows",
  "saturnsql",
  "sportstatsapi",
  "unthread",
  "wireflow",
  "shortcut",
  "typefully",
  "eraser",
  "ticktick",
  "15five",
  "vibeseo",
  "admetrics",
  "aeondata",
  "agorapulse",
  "ai2sql",
  "bettership",
  "brainfish",
  "brandefense",
  "brapi",
  "briefcase",
  "buzzlytics",
  "chargehub",
  "cloudconvert",
  "document360",
  "databuddy",
  "datasets-ai",
  "dealflowpro",
  "deformity",
  "diarize",
  "dover",
  "flowise",
  "flowstep",
  "fluidcrm",
  "fluxmail",
  "foodready",
  "flowcrews",
  "flownato",
  "fluix",
  "folloze",
  "folkso",
  "freddy-coach",
  "fundra",
  "genwave",
  "getwhys",
  "gitcms",
  "glaciergrid",
  "guruwalk",
  "hoppier",
  "hubbl",
  "impactpilot",
  "inbox-zero",
  "indexos",
  "inly",
  "goodtime",
  "everyn",
  "fieldy",
  "fieldcamp",
  "filmit",
  "fintrx",
  "firezone",
  "forte-platforms",
  "hireotto-tagmanager",
  "hireotto-ga4",
  "inkspired",
  "insidertrades",
  "agentcollect",
  "agentisend",
  "ai-website-security",
  "anchor",
  "anry",
  "beemdata",
  "billybets",
  "bingers",
  "bir",
  "botnotice",
  "botsona",
  "bowlwise",
  "brandwise",
  "bridgeapp",
  "brika",
  "buzzsearch",
  "byq",
  "capable",
  "caretta",
  "carrick",
  "charm",
  "chessigma",
  "chinafootnotes",
  "clawifi",
  "codemouse",
  "commslayer",
  "connic",
  "connectmachine",
  "converly",
  "coragents",
  "cora",
  "craaft",
  "crawlraven",
  "crazypos",
  "cyberlibrary",
  "dingduff",
  "display",
  "dock",
  "docstash",
  "contextaco",
  "datadiscourse",
  "datapinter",
  "dataseries",
  "davis-stirling",
  "dechonet",
  "deley",
  "destiny-atlas",
  "dforms",
  "dgsl",
  "dottsign",
  "embersites",
  "eatingbuddy",
  "duckify",
  "duesy",
  "egantic",
  "eino",
  "enumera",
  "epicure",
  "eqolux",
  "esim-now",
  "escourtly",
  "essentio",
  "etropo",
  "evidence-studio",
  "beexcellent",
  "ausfuellpilot",
  "fillo",
  "findenergyrates",
  "finology",
  "firehose",
  "fishfriender",
  "fitfileforge",
  "flashalpha",
  "fleek-deals",
  "fork",
  "formasty",
  "freehire",
  "fundfacts",
  "seorecords",
  "nowgetitdone",
  "gilbert-assistant",
  "gimmetext",
  "giljo",
  "gosendit",
  "program-integrity",
  "gov-peak",
  "feralui",
  "granter",
  "gro",
  "gridset",
  "gumnut",
  "hamla",
  "hirly",
  "hootlens",
  "hubpost",
  "inboxapp",
  "getinkspired",
]);
const ONE_CLICK = CATALOG.filter((p) => ONE_CLICK_IDS.has(p.id));

export default function Connectors() {
  const t = useT();
  const location = useLocation();
  const [tab, setTab] = useState("discover");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [showCustom, setShowCustom] = useState(false);
  const [connectingId, setConnectingId] = useState(null);
  const [callbackState, setCallbackState] = useState(null);
  const [authModal, setAuthModal] = useState(null); // { provider, authInfo }
  const [audits, setAudits] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [managedServers, setManagedServers] = useState([]);
  const [builtinOverrides, setBuiltinOverrides] = useState([]);
  const awaitingTab = useRef(false);

  const loadManagedServers = useCallback(async () => {
    try {
      const response = await base44.functions.invoke("adminMcpRegistry", { action: "list" });
      const invocationError = Reflect.get(response || {}, "error");
      if (invocationError) throw invocationError;
      const data = response.data ?? response;
      setManagedServers(Array.isArray(data.servers) ? data.servers : []);
      setBuiltinOverrides(Array.isArray(data.builtin_overrides) ? data.builtin_overrides.filter((item) => item.provider_id !== "github") : []);
    } catch {
      setManagedServers([]);
    }
  }, []);

  const loadConnections = useCallback(async () => {
    setLoading(true);
    try {
      const page = await base44.entities.ConnectorConnection.filter(
        { status: { $ne: "deleted" } },
        { sort: "-created_date", limit: 100 }
      );
      setConnections(page.items || []);
    } catch { setConnections([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadConnections(); loadManagedServers(); }, [loadConnections, loadManagedServers]);

  useEffect(() => {
    const requestedId = new URLSearchParams(location.search).get("manage");
    if (!requestedId || loading) return;
    const connection = connections.find((item) => item.id === requestedId);
    if (connection) {
      setTab("yours");
      setSelected(connection);
    }
  }, [location.search, connections, loading]);

  const loadAudits = useCallback(async () => {
    try {
      const page = await base44.entities.ProviderAudit.filter({}, { limit: 300 });
      const map = {};
      (page.items || []).forEach((a) => { map[a.provider_id] = a; });
      setAudits(map);
    } catch { setAudits({}); }
  }, []);

  useEffect(() => {
    loadAudits();
    base44.auth.me().then((u) => setIsAdmin(u?.role === "admin")).catch(() => {});
  }, [loadAudits]);

  // The provider's return trip is finished by the ConnectorCallback page. When that happens in
  // another tab, refresh here once it reports back or once the user returns to this tab.
  useEffect(() => {
    const refresh = () => { loadConnections(); loadAudits(); loadManagedServers(); };
    const onMessage = (e) => {
      if (e.data?.type !== "hudby:connector-connected") return;
      awaitingTab.current = false;
      setCallbackState({ status: "success", message: "Your connector is ready to use." });
      refresh();
    };
    const onFocus = () => {
      if (!awaitingTab.current) return;
      awaitingTab.current = false;
      setCallbackState((s) => (s?.status === "processing" ? null : s));
      refresh();
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", onFocus);
    };
  }, [loadConnections, loadAudits, loadManagedServers]);

  const startSignIn = (url, name, authWindow = null) => {
    if (openAuthUrl(url, "/connectors", authWindow) !== "tab") return;
    awaitingTab.current = true;
    setCallbackState({
      status: "processing",
      title: `Finish signing in to ${name}`,
      message: "Complete the sign-in in the new tab. This page updates automatically when you're done.",
    });
  };

  const connectionMap = {};
  connections.forEach((c) => { connectionMap[c.provider_id] = c; });

  const managedCatalog = managedServers.map((server) => {
    let domain = "";
    try { domain = new URL(server.server_url).hostname; } catch {}
    return {
      id: `managed_${server.id}`,
      name: server.name,
      description: server.description || server.server_info?.instructions || "",
      category: server.category || "Other",
      domain,
      mcp_url: server.server_url,
      favicon_url: server.favicon_url || "",
      server_info: server.server_info || {},
      discovered_tools: server.discovered_tools || [],
      docs_url: server.docs_url || "",
      setup_instructions: server.setup_instructions || "",
      managed: true,
    };
  });

  const overrideById = new Map(builtinOverrides.map((item) => [item.provider_id, item]));
  const platformCatalog = ONE_CLICK.map((provider) => {
    const override = provider.id === "github" ? null : overrideById.get(provider.id);
    let domain = provider.domain;
    try { if (override?.server_url) domain = new URL(override.server_url).hostname; } catch {}
    return {
      ...provider,
      ...(override ? {
        name: override.name || provider.name,
        description: override.description ?? provider.description,
        category: override.category || provider.category,
        mcp_url: override.server_url || null,
        docs_url: override.docs_url ?? provider.docs_url,
        setup_instructions: override.setup_instructions ?? provider.setup_instructions,
      } : {}),
      domain,
      managed: false,
    };
  }).filter((provider) => !overrideById.get(provider.id)?.is_deleted);
  const filteredCatalog = [...platformCatalog, ...managedCatalog].filter((p) => {
    if (category !== "All categories" && getBroadConnectorCategory(p.category) !== category) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) ||
           p.description.toLowerCase().includes(q) ||
           p.category.toLowerCase().includes(q) ||
           getBroadConnectorCategory(p.category).toLowerCase().includes(q);
  });

  const filteredConnections = connections.filter((c) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return (c.provider_name || "").toLowerCase().includes(q) ||
           (c.description || "").toLowerCase().includes(q) ||
           (c.category || "").toLowerCase().includes(q);
  });

  const handleConnect = async (provider, authWindow = prepareAuthWindow()) => {
    setConnectingId(provider.id);
    try {
      const connectParams = provider.managed
        ? { provider_url: provider.mcp_url, display_name: provider.name, description: provider.description }
        : { provider_id: provider.id };
      const res = await base44.functions.invoke("mcpConnect", connectParams);
      const data = res.data || res;
      if (data.authorization_url) {
        startSignIn(data.authorization_url, provider.name, authWindow);
      } else if (data.success) {
        closeAuthWindow(authWindow);
        loadConnections();
        loadAudits();
      } else if (data.setup_required) {
        closeAuthWindow(authWindow);
        setAuthModal({ provider, authInfo: data });
      } else {
        closeAuthWindow(authWindow);
        setCallbackState({ status: "error", message: data.error || "Failed to connect" });
      }
    } catch (e) {
      closeAuthWindow(authWindow);
      const errData = e?.response?.data || {};
      const msg = errData.error || e?.message || "Failed to connect";
      if (errData.setup_required) {
        setAuthModal({ provider, authInfo: errData });
      } else {
        setCallbackState({
          status: "error",
          message: /rate limit/i.test(msg)
            ? "Too many requests. Please wait a moment and try again."
            : msg,
        });
      }
    } finally { setConnectingId(null); }
  };

  // Deep-link: /connectors?connect=<providerId> auto-starts the connect flow once.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("connect");
    if (!id) return;
    const provider = ONE_CLICK.find((p) => p.id === id);
    if (provider) handleConnect(provider);
    // Clean the query so a refresh doesn't re-trigger.
    window.history.replaceState({}, "", "/connectors");
  }, []);

  // Called by ConnectorAuthModal after user enters credentials
  const handleAuthConnect = async (params) => {
    const authWindow = prepareAuthWindow();
    try {
      const res = await base44.functions.invoke("mcpConnect", params);
      const data = res.data || res;
      if (data.authorization_url) {
        const name = authModal?.provider?.name || "the service";
        setAuthModal(null);
        startSignIn(data.authorization_url, name, authWindow);
      } else if (data.success) {
        closeAuthWindow(authWindow);
        setAuthModal(null);
        loadConnections();
        loadAudits();
      } else {
        closeAuthWindow(authWindow);
        throw new Error(data.error || "Connection failed");
      }
    } catch (error) {
      closeAuthWindow(authWindow);
      throw error;
    }
  };

  const handleConnectOAuth = async (params) => {
    const authWindow = prepareAuthWindow();
    try {
      const res = await base44.functions.invoke("mcpConnect", params);
      const data = res.data || res;
      if (data.authorization_url) {
        setShowCustom(false);
        startSignIn(data.authorization_url, params.display_name || "your service", authWindow);
      } else if (data.success) {
        closeAuthWindow(authWindow);
        loadConnections();
        loadAudits();
      } else {
        closeAuthWindow(authWindow);
        throw new Error(data.error || "Failed to start OAuth flow");
      }
    } catch (error) {
      closeAuthWindow(authWindow);
      throw error;
    }
  };

  const handleConnectToken = async (params) => {
    const res = await base44.functions.invoke("mcpManage", { action: "connect_custom", ...params });
    const data = res.data || res;
    if (!data.success) throw new Error(data.error || "Connection failed");
    loadConnections();
  };

  const handleManage = async (action, params) => {
    const res = await base44.functions.invoke("mcpManage", { action, ...params });
    return res.data || res;
  };

  const handleDisconnect = async (connectionId) => {
    await base44.functions.invoke("mcpManage", { action: "disconnect", connection_id: connectionId });
    loadConnections();
  };

  const handleSaveApp = async (params) => {
    const authWindow = prepareAuthWindow();
    try {
      await base44.functions.invoke("mcpAdmin", { action: "save_app", ...params });
      const provider = authModal?.provider;
      setAuthModal(null);
      await loadAudits();
      if (provider) handleConnect(provider, authWindow);
      else closeAuthWindow(authWindow);
    } catch (error) {
      closeAuthWindow(authWindow);
      throw error;
    }
  };

  return (
    <div className="connectors-page hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        <div className="mb-6">
          <AnimatedPageTitle text={t("connectors.title")} fontSize={24} className="hudby-text-bright text-2xl font-semibold tracking-tight" />
          <p className="hudby-muted mt-1 text-[13.5px]">{t("connectors.subtitle")}</p>
        </div>

        <AnimatePresence>
          {callbackState?.status === "processing" && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-2xl border p-4"
              style={{ borderColor: "rgb(var(--hudby-accent-rgb) / 0.25)", background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb) / 0.08), rgb(var(--hudby-accent-deep-rgb) / 0.03))" }}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgb(var(--hudby-accent-rgb) / 0.12)" }}>
                <Loader2 size={16} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div className="min-w-0">
                <p className="hudby-text-bright text-[13px] font-semibold">{callbackState.title || t("connectors.completingAuth")}</p>
                <p className="hudby-muted text-[11.5px]">{callbackState.message || t("connectors.connectingAccount")}</p>
              </div>
            </motion.div>
          )}
          {callbackState?.status === "success" && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-2xl border p-4"
              style={{ borderColor: "rgb(var(--hudby-success-rgb) / 0.25)", background: "linear-gradient(135deg, rgb(var(--hudby-success-rgb) / 0.08), rgb(var(--hudby-success-rgb) / 0.03))" }}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgb(var(--hudby-success-rgb) / 0.12)" }}>
                <Check size={16} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
              </div>
              <div className="min-w-0">
                <p className="hudby-text-bright text-[13px] font-semibold">{t("connectors.connected")}</p>
                <p className="hudby-muted text-[11.5px]">{callbackState.message}</p>
              </div>
            </motion.div>
          )}
          {callbackState?.status === "error" && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-2xl border p-4"
              style={{ borderColor: "rgb(var(--hudby-danger-rgb) / 0.25)", background: "linear-gradient(135deg, rgb(var(--hudby-danger-rgb) / 0.08), rgb(var(--hudby-danger-rgb) / 0.03))" }}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgb(var(--hudby-danger-rgb) / 0.12)" }}>
                <AlertCircle size={16} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
              </div>
              <div className="min-w-0">
                <p className="hudby-text-bright text-[13px] font-semibold">{t("connectors.connectionFailed")}</p>
                <p className="hudby-muted text-[11.5px]">{callbackState.message}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Switcher + search + add your own */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Switcher tab={tab} setTab={setTab} yoursCount={connections.length} />
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
              <Search size={14} className="hudby-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("connectors.search")}
                className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border py-2 pl-9 pr-3 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
              />
            </div>
            {tab === "discover" && (
              <select
                aria-label="Filter connectors by category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="hudby-border hudby-surface-2 hudby-text min-w-[148px] rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
              >
                <option value="All categories">All categories</option>
                {BROAD_CONNECTOR_CATEGORIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            )}
            <GlassButton onClick={() => setShowCustom(true)} className="shrink-0 px-3.5 py-2 text-[12.5px]">
              <Plus size={14} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" />
              {t("connectors.addYourOwn")}
            </GlassButton>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 size={24} className="animate-spin hudby-muted" />
            <p className="hudby-muted mt-3 text-[13px]">{t("connectors.loading")}</p>
          </div>
        ) : tab === "discover" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredCatalog.map((provider) => (
              <ConnectorCard
                key={provider.id}
                provider={{ ...provider, category: getBroadConnectorCategory(provider.category) }}
                connection={provider.managed
                  ? connections.find((item) => item.provider_url === provider.mcp_url && item.provider_name === provider.name)
                  : connectionMap[provider.id]}
                audit={audits[provider.id]}
                isAdmin={isAdmin}
                onConnect={handleConnect}
                onConfigure={setSelected}
                onDisconnect={handleDisconnect}
                busy={connectingId === provider.id}
              />
            ))}
            {filteredCatalog.length === 0 && (
              <div className="col-span-full py-12 text-center">
                <p className="hudby-muted text-[13px]">{t("connectors.noResults")}</p>
              </div>
            )}
          </div>
        ) : (
          <div>
            <button
              onClick={() => setShowCustom(true)}
              className="group mb-4 flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition-all hover:bg-[rgb(var(--hudby-accent-rgb)/0.04)]"
              style={{ borderColor: "rgb(var(--hudby-accent-rgb) / 0.25)" }}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb) / 0.15), rgb(var(--hudby-accent-deep-rgb) / 0.08))" }}>
                <Sparkles size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div className="flex-1">
                <p className="hudby-text-bright text-[13.5px] font-semibold">{t("connectors.addCustom")}</p>
                <p className="hudby-muted mt-0.5 text-[12px]">{t("connectors.addCustomDesc")}</p>
              </div>
              <Plus size={18} className="hudby-muted transition-colors group-hover:text-[rgb(var(--hudby-accent-rgb))]" />
            </button>

            {filteredConnections.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredConnections.map((conn) => {
                  const provider = CATALOG.find((p) => p.id === conn.provider_id);
                  return (
                    <ConnectorCard
                      key={conn.id}
                      provider={provider || { name: conn.provider_name, domain: "", description: conn.description, category: conn.category }}
                      connection={conn}
                      audit={audits[conn.provider_id]}
                      isAdmin={isAdmin}
                      onConnect={() => {}}
                      onConfigure={setSelected}
                      onDisconnect={handleDisconnect}
                    />
                  );
                })}
              </div>
            ) : (
              !search && (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="hudby-muted mb-3 flex h-12 w-12 items-center justify-center rounded-full hudby-surface-3">
                    <Plug size={22} />
                  </div>
                  <p className="hudby-text text-[14px] font-medium">{t("connectors.noConnectors")}</p>
                  <p className="hudby-muted mt-1 text-[12.5px]">{t("connectors.noConnectorsDesc")}</p>
                </div>
              )
            )}
          </div>
        )}
      </div>

      {selected && (
        <ConnectorDetail
          connection={selected}
          onClose={() => { setSelected(null); loadConnections(); }}
          onUpdate={handleManage}
          onDisconnect={handleDisconnect}
        />
      )}

      {showCustom && (
        <CustomConnectorModal
          onClose={() => setShowCustom(false)}
          onConnectOAuth={handleConnectOAuth}
          onConnectToken={handleConnectToken}
        />
      )}

      {authModal && (
        <ConnectorAuthModal
          provider={authModal.provider}
          authInfo={authModal.authInfo}
          onClose={() => setAuthModal(null)}
          onConnect={handleAuthConnect}
          onSaveApp={handleSaveApp}
        />
      )}
    </div>
  );
}

function Switcher({ tab, setTab, yoursCount }) {
  const t = useT();
  const items = [
    { key: "discover", label: t("connectors.discover") },
    { key: "yours", label: t("connectors.yours"), count: yoursCount },
  ];
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-1">
      {items.map((it) => {
        const active = tab === it.key;
        return (
          <button
            key={it.key}
            onClick={() => setTab(it.key)}
            className="relative rounded-lg px-4 py-1.5 text-[13px] font-medium transition-colors"
            style={active ? { color: "rgb(var(--hudby-text-bright-rgb))" } : { color: "rgb(var(--hudby-muted-rgb))" }}
          >
            {active && (
              <motion.span
                layoutId="conn-switcher"
                className="absolute inset-0 rounded-lg"
                style={{ background: "rgb(var(--hudby-surface-3-rgb))", border: "1px solid rgb(var(--hudby-border-rgb))" }}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {it.label}
              {it.count > 0 && (
                <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={active ? { background: "rgb(var(--hudby-accent-rgb) / 0.2)", color: "rgb(var(--hudby-accent-bright-rgb))" } : { background: "rgb(var(--hudby-surface-2-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}>
                  {it.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}