import { ShieldCheck } from "lucide-react";

const inputCls = "hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]";

export default function AppCredentialsFields({ providerName, redirectUri, scopes, clientId, clientSecret, onClientId, onClientSecret }) {
  return (
    <>
      <div className="rounded-lg border p-2.5" style={{ borderColor: "rgb(var(--hudby-border-rgb) / 0.6)", background: "rgb(var(--hudby-muted-rgb) / 0.04)" }}>
        <p className="hudby-muted text-[10.5px] leading-relaxed">
          In {providerName}'s developer portal, create an OAuth app with this redirect URI. You only do this once — every user then connects with one click.
        </p>
        <div className="hudby-mono mt-1.5 flex items-center gap-1.5 break-all rounded bg-[rgb(var(--hudby-muted-rgb)/0.1)] px-2 py-1.5 text-[10px] text-[rgb(var(--hudby-text-rgb))]">
          <ShieldCheck size={11} className="shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          {redirectUri}
        </div>
        {scopes?.length > 0 && (
          <p className="hudby-muted mt-2 text-[10.5px] leading-relaxed">
            Grant these scopes: <span className="hudby-mono hudby-text">{scopes.join(" ")}</span>
          </p>
        )}
      </div>
      <div>
        <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Client ID</label>
        <input value={clientId} onChange={(e) => onClientId(e.target.value)} placeholder="OAuth client ID" className={inputCls} />
      </div>
      <div>
        <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Client secret</label>
        <input value={clientSecret} onChange={(e) => onClientSecret(e.target.value)} type="password" placeholder="OAuth client secret" className={inputCls} />
        <p className="hudby-muted mt-1 text-[10.5px] leading-relaxed">Leave empty for public clients. Stored on the server only and never sent back to the browser.</p>
      </div>
    </>
  );
}