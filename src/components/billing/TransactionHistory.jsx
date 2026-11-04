import { Download, FileText, Loader2, Wallet } from "lucide-react";
import TransactionHistoryRow from "@/components/billing/TransactionHistoryRow";
import TransactionHistoryFooter from "@/components/billing/TransactionHistoryFooter";
import { useT } from "@/lib/i18n";

export default function TransactionHistory({ transactions = [], txPage = 0, pageLoading = false, loading = false, hasMore = false, goToPage, onExport, error, onRetry, className = "" }) {
  const t = useT();
  return (
    <section className={`billing-history-panel hudby-surface hudby-border flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border p-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="hudby-text-bright text-[14px] font-semibold">{t("billing.transactionHistory")}</h3>
        <div className="flex items-center gap-1.5">
          <button onClick={onExport} disabled={!transactions.length} className="hudby-glass-btn-ghost flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] disabled:opacity-40" title="Export transactions as CSV"><Download size={12} /> Export</button>
          <a href="https://whop.com/@me/settings/orders/" target="_blank" rel="noopener noreferrer" className="hudby-glass-btn-ghost flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px]" title="View your Whop receipts"><FileText size={12} /> Receipts</a>
        </div>
      </div>
      <div className="hudby-scroll mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
        {error ? (
          <div className="hudby-muted flex h-full flex-col items-center justify-center gap-3 text-[12px]" role="alert">Couldn't load transaction history.<button onClick={onRetry} className="settings-action px-3 py-2">Try again</button></div>
        ) : loading ? (
          <div className="hudby-muted flex h-full items-center justify-center gap-2 text-[12px]" role="status"><Loader2 size={16} className="animate-spin" /> Loading transactions...</div>
        ) : transactions.length ? (
          <div className="space-y-0.5">{transactions.map(tx => <TransactionHistoryRow key={tx.id} transaction={tx} />)}</div>
        ) : (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="hudby-muted hudby-surface-3 mb-2 flex h-10 w-10 items-center justify-center rounded-full"><Wallet size={18} /></div>
            <p className="hudby-text text-[13px] font-medium">{t("billing.noTransactions")}</p>
            <p className="hudby-muted mt-0.5 text-[12px]">{t("billing.noTransactionsDesc")}</p>
          </div>
        )}
      </div>
      <TransactionHistoryFooter txPage={txPage} pageLoading={pageLoading} hasMore={hasMore} goToPage={goToPage} />
    </section>
  );
}