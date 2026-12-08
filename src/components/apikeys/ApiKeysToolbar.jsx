import { Activity, KeyRound, Plus } from "lucide-react";
import GlassButton from "@/components/connectors/GlassButton";
import { useT } from "@/lib/i18n";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";

export default function ApiKeysToolbar({ requestCount, keyCount, onCreate }) {
  const t = useT();
  return (
    <>
      <div className="mb-6">
        <AnimatedPageTitle text={t("apiKeys.title")} fontSize={24} className="hudby-text-bright text-2xl font-semibold tracking-tight" />
        <p className="hudby-muted mt-1 text-[13.5px]">{t("apiKeys.subtitle")}</p>
      </div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { icon: Activity, label: t("apiKeys.apiRequests"), value: requestCount.toLocaleString() },
            { icon: KeyRound, label: t("apiKeys.totalKeys"), value: keyCount },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="api-stat-pill flex items-center gap-2 rounded-lg px-3 py-2 text-[12px]">
              <Icon size={13} className="hudby-muted" /><span className="hudby-muted">{label}</span><span className="hudby-text-bright font-semibold tabular-nums">{value}</span>
            </div>
          ))}
        </div>
        <GlassButton onClick={onCreate} className="shrink-0 self-start px-3.5 py-2 text-[12.5px] sm:self-auto">
          <Plus size={14} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" />{t("apiKeys.createKey")}
        </GlassButton>
      </div>
    </>
  );
}