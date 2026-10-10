// Connectors page — browse catalog, manage connections, handle OAuth callbacks
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, Loader2, Check, AlertCircle, Plug } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CATALOG } from "@/lib/connectorCatalog";
import ConnectorCard from "@/components/connectors/ConnectorCard";
import ConnectorDetail from "@/components/connectors/ConnectorDetail";
import CustomConnectorModal from "@/components/connectors/CustomConnectorModal";
import ConnectorAuthModal from "@/components/connectors/ConnectorAuthModal";
import AuditSummary from "@/components/connectors/AuditSummary";
import { readinessOf } from "@/lib/connectorStatus";

export default function Connectors() {
  const [tab, setTab] = useState("discover");
  const [search, setSearch] = useState("");
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [showCustom, setShowCustom] = useState(false);
  const [connectingId, setConnectingId] = useState(null);
  const [callbackState, setCallbackState] = useState(null);
  const [authModal, setAuthModal] = useState(null); // { provider, authInfo }
  const [audits, setAudits] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [group, setGroup] = useState("all");
  const [rechecking, setRechecking] = useState(false);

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

  useEffect(() => { loadConnections(); }, [loadConnections]);

  const loadAudits = useCallback(async () => {
    const page = await base44.entities.ProviderAudit.filter({}, { limit: 300 });
    const map = {};
    (page.items || []).forEach((a) => { map[a.provider_id] = a; });
    setAudits(map);
  }, []);

  useEffect(() => {
    loadAudits();
    base44.auth.me().then((u) => setIsAdmin(u?.role === "admin")).catch(() => {});
  }, [loadAudits]);

  // Handle OAuth callback
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (code && state) {
      setCallbackState({ status: "processing" });
      window.history.replaceState({}, "", "/connectors");
      (async () => {
        try {
          const res = await base44.functions.invoke("mcpCallback", { code, state });
          const data = res.data || res;
          if (data.success) {
            setCallbackState({ status: "success", message: `${data.provider_name} connected with ${data.tools_discovered} tools` });
            loadConnections();
            loadAudits();
            const returnTo = sessionStorage.getItem("oauth_return_to");
            if (returnTo) {
              sessionStorage.removeItem("oauth_return_to");
              setTimeout(() => { window.location.href = returnTo; }, 900);
            }
          } else {
            setCallbackState({ status: "error", message: data.error || "Authorization failed" });
            loadConnections();
          }
        } catch (e) {
          setCallbackState({ status: "error", message: e?.response?.data?.error || e?.message || "Authorization failed" });
        }
      })();
    }
  }, []);

  const connectionMap = {};
  connections.forEach((c) => { connectionMap[c.provider_id] = c; });

  const filteredCatalog = CATALOG.filter((p) => {
    if (group === "verified" && !audits[p.id]?.verified_at) return false;
    if (group !== "all" && group !== "verified" && readinessOf(audits[p.id]) !== group) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) ||
           p.description.toLowerCase().includes(q) ||
           p.category.toLowerCase().includes(q);
  });

  const filteredConnections = connections.filter((c) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return (c.provider_name || "").toLowerCase().includes(q) ||
           (c.description || "").toLowerCase().includes(q) ||
           (c.category || "").toLowerCase().includes(q);
  });

  const handleConnect = async (provider) => {
    setConnectingId(provider.id);
    try {
      const res = await base44.functions.invoke("mcpConnect", { provider_id: provider.id });
      const data = res.data || res;
      if (data.authorization_url) {
        window.location.href = data.authorization_url;
      } else if (data.success) {
        loadConnections();
        loadAudits();
      } else if (data.setup_required) {
        setAuthModal({ provider, authInfo: data });
      } else {
        setCallbackState({ status: "error", message: data.error || "Failed to connect" });
      }
    } catch (e) {
      const errData = e?.response?.data || {};
      if (errData.setup_required) {
        setAuthModal({ provider, authInfo: errData });
      } else {
        setCallbackState({ status: "error", message: errData.error || e?.message || "Failed to connect" });
      }
    } finally { setConnectingId(null); }
  };

  // Called by ConnectorAuthModal after user enters credentials
  const handleAuthConnect = async (params) => {
    const res = await base44.functions.invoke("mcpConnect", params);
    const data = res.data || res;
    if (data.authorization_url) {
      window.location.href = data.authorization_url;
    } else if (data.success) {
      setAuthModal(null);
      loadConnections();
      loadAudits();
    } else {
      throw new Error(data.error || "Connection failed");
    }
  };

  const handleConnectOAuth = async (params) => {
    const res = await base44.functions.invoke("mcpConnect", params);
    const data = res.data || res;
    if (data.authorization_url) {
      window.location.href = data.authorization_url;
    } else {
      throw new Error(data.error || "Failed to start OAuth flow");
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
    await base44.functions.invoke("mcpAdmin", { action: "save_app", ...params });
    const provider = authModal?.provider;
    setAuthModal(null);
    await loadAudits();
    if (provider) handleConnect(provider);
  };

  const runAudit = async () => {
    setRechecking(true);
    try {
      await base44.functions.invoke("mcpAdmin", { action: "audit" });
      await loadAudits();
    } finally { setRechecking(false); }
  };

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        <div className="mb-6">
          <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">Connectors</h1>
          <p className="hudby-muted mt-1 text-[13.5px]">Connect external services to your AI — tools are available in chat automatically</p>
        </div>

        <AnimatePresence>
          {callbackState?.status === "processing" && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-xl border p-3.5"
              style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.3)", background: "rgba(var(--hudby-accent-rgb),0.06)" }}>
              <Loader2 size={17} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              <span className="hudby-text text-[13px] font-medium">Completing authorization...</span>
            </motion.div>
          )}
          {callbackState?.status === "success" && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-xl border p-3.5"
              style={{ borderColor: "rgba(var(--hudby-success-rgb),0.3)", background: "rgba(var(--hudby-success-rgb),0.06)" }}>
              <Check size={17} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
              <span className="hudby-text text-[13px] font-medium">{callbackState.message}</span>
            </motion.div>
          )}
          {callbackState?.status === "error" && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-xl border p-3.5"
              style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.3)", background: "rgba(var(--hudby-danger-rgb),0.06)" }}>
              <AlertCircle size={17} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
              <span className="hudby-text text-[13px] font-medium">{callbackState.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1.5">
            <TabButton active={tab === "discover"} onClick={() => setTab("discover")} label="Discover" />
            <TabButton active={tab === "yours"} onClick={() => setTab("yours")} label={`Yours${connections.length ? ` (${connections.length})` : ""}`} />
          </div>
          <div className="relative flex-1 sm:max-w-xs">
            <Search size={14} className="hudby-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search integrations..."
              className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border py-2 pl-9 pr-3 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 size={24} className="animate-spin hudby-muted" />
            <p className="hudby-muted mt-3 text-[13px]">Loading connectors...</p>
          </div>
        ) : tab === "discover" ? (
          <>
          <AuditSummary
            providers={CATALOG}
            audits={audits}
            group={group}
            onGroup={setGroup}
            isAdmin={isAdmin}
            onRecheck={runAudit}
            rechecking={rechecking}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredCatalog.map((provider) => (
              <ConnectorCard
                key={provider.id}
                provider={provider}
                connection={connectionMap[provider.id]}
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
                <p className="hudby-muted text-[13px]">No integrations match your filters</p>
              </div>
            )}
          </div>
          </>
        ) : (
          <div>
            <button
              onClick={() => setShowCustom(true)}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed py-3.5 text-[13px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]"
              style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.3)", color: "rgb(var(--hudby-accent-rgb))" }}
            >
              <Plus size={15} /> Add custom connector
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
                  <p className="hudby-text text-[14px] font-medium">No connectors yet</p>
                  <p className="hudby-muted mt-1 text-[12.5px]">Browse the Discover tab to connect your first integration</p>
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

function TabButton({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
        active ? "hudby-text-bright" : "hudby-muted hover:hudby-text"
      }`}
      style={active ? {
        background: "rgba(var(--hudby-accent-rgb),0.1)",
        boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.25)",
      } : undefined}
    >
      {label}
    </button>
  );
}