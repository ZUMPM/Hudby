import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Plug } from "lucide-react";
import Favicon from "./Favicon";
import AuthModeBadge from "./AuthModeBadge";
import ConnectorCardActions from "./ConnectorCardActions";
import { useT, useCatalogDict } from "@/lib/i18n";

function getBaseDomain(hostname = "") {
  const host = String(hostname).toLowerCase().replace(/^www\./, "");
  if (host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return host;
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const compoundSuffixes = new Set(["co.uk", "org.uk", "ac.uk", "com.au", "net.au", "org.au", "co.nz", "com.br", "com.mx", "co.jp", "co.in", "com.sg", "com.tr", "com.cn", "com.hk", "com.tw", "com.my", "co.za"]);
  const suffix = parts.slice(-2).join(".");
  return parts.slice(compoundSuffixes.has(suffix) ? -3 : -2).join(".");
}

const STATUS_KEYS = {
  connected: "connector.connected",
  error: "connector.error",
  expired: "connector.expired",
  pending: "connector.pending",
  none: "connector.notConnected",
};

const STATUS_TONES = {
  connected: "--hudby-success-rgb",
  error: "--hudby-danger-rgb",
  expired: "--hudby-warning-rgb",
  pending: "--hudby-warning-rgb",
  none: "--hudby-muted-rgb",
};

export default function ConnectorCard(props) {
  const { provider, connection, audit } = props;
  const t = useT();
  const tDesc = useCatalogDict();
  const statusKey = connection ? STATUS_KEYS[connection.status] || STATUS_KEYS.pending : STATUS_KEYS.none;
  const statusTone = STATUS_TONES[connection?.status] || STATUS_TONES.none;
  const scopes = audit?.scopes || [];
  const [managedFaviconIndex, setManagedFaviconIndex] = useState(0);
  const managedBaseDomain = getBaseDomain(provider?.domain || "");
  const managedGoogleFavicon = managedBaseDomain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(managedBaseDomain)}&sz=64` : "";
  const storedFavicon = (() => {
    try {
      const storedHost = new URL(provider?.favicon_url || "").hostname;
      return storedHost && (storedHost === managedBaseDomain || storedHost === `www.${managedBaseDomain}`) ? provider.favicon_url : "";
    } catch { return ""; }
  })();
  const managedFaviconSources = [...new Set([
    storedFavicon,
    managedGoogleFavicon,
    managedBaseDomain ? `https://${managedBaseDomain}/favicon.ico` : "",
    managedBaseDomain ? `https://${managedBaseDomain}/favicon.png` : "",
    managedBaseDomain ? `https://${managedBaseDomain}/apple-touch-icon.png` : "",
  ].filter(Boolean))];

  useEffect(() => {
    setManagedFaviconIndex(0);
  }, [provider?.favicon_url, provider?.domain]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="hudby-data-card relative flex flex-col rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-4 transition-colors duration-300 hover:border-[rgb(var(--hudby-border-rgb))] hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
    >
      <div className="flex items-start justify-between">
        {provider?.managed ? (
          managedFaviconSources[managedFaviconIndex] ? (
            <img
              src={managedFaviconSources[managedFaviconIndex]}
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg object-contain"
              loading="lazy"
              onError={() => setManagedFaviconIndex((index) => index + 1)}
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg hudby-surface-3"><Plug size={18} className="hudby-muted"/></div>
          )
        ) : <Favicon domain={provider?.domain} url={provider?.favicon_url || connection?.favicon_url} size={36} />}
        <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
          style={{ background: `rgb(var(${statusTone}) / 0.1)`, color: `rgb(var(${statusTone}))` }}>
          {t(statusKey)}
        </span>
      </div>

      <div className="mt-3 flex-1">
        <h3 className="hudby-text-bright text-[14px] font-semibold">{provider?.name || connection?.provider_name}</h3>
        {provider?.managed && provider?.server_info?.name && (
          <p className="hudby-muted mt-0.5 text-[10.5px]">{provider.server_info.name}{provider.server_info.version ? ` · v${provider.server_info.version}` : ""}</p>
        )}
        <p className="hudby-muted mt-1 line-clamp-2 text-[12px] leading-relaxed">
          {tDesc(provider?.description || connection?.description) || t("connector.customMcp")}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
        {provider?.category && <span className="hudby-muted rounded-md hudby-surface-3 px-1.5 py-0.5">{provider.category}</span>}
        {provider?.managed && provider?.discovered_tools?.length > 0 && <span className="hudby-muted rounded-md hudby-surface-3 px-1.5 py-0.5">{provider.discovered_tools.length} tools</span>}
        {provider?.id && <AuthModeBadge audit={audit} />}
        {connection?.tools?.length > 0 && (
          <span className="hudby-muted flex items-center gap-1"><Plug size={10} /> {connection.tools.length} {t("connector.tools")}</span>
        )}
      </div>

      {scopes.length > 0 && (
        <p className="hudby-muted mt-2 truncate text-[11px]" title={scopes.join(", ")}>
          {t("connector.permissions")} {scopes.slice(0, 3).join(", ")}{scopes.length > 3 ? ` +${scopes.length - 3}` : ""}
        </p>
      )}
      {connection?.status === "error" && connection.error_message && (
        <p className="mt-2 line-clamp-2 text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{connection.error_message}</p>
      )}

      <div className="mt-3">
        <ConnectorCardActions {...props} />
      </div>
    </motion.div>
  );
}
