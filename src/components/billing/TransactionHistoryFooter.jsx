import { ChevronLeft, ChevronRight, XCircle } from "lucide-react";

export default function TransactionHistoryFooter({ txPage, pageLoading, hasMore, goToPage }) {
  return (
    <div className="hudby-border mt-3 border-t pt-3">
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => goToPage(txPage - 1)} disabled={txPage === 0 || pageLoading} className="hudby-glass-btn-ghost flex items-center gap-1 px-3 py-1.5 text-[12px] disabled:opacity-30">
          <ChevronLeft size={13} /> Prev
        </button>
        <span className="hudby-muted text-[11.5px] font-medium">{pageLoading ? "Loading…" : `Page ${txPage + 1}`}</span>
        <button onClick={() => goToPage(txPage + 1)} disabled={!hasMore || pageLoading} className="hudby-glass-btn-ghost flex items-center gap-1 px-3 py-1.5 text-[12px] disabled:opacity-30">
          Next <ChevronRight size={13} />
        </button>
      </div>
      <a href="https://whop.com/@me/settings/orders/" target="_blank" rel="noopener noreferrer" className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex w-full items-center justify-center gap-1.5 py-1.5 text-[12px] transition-colors">
        <XCircle size={13} /> Cancel subscriptions
      </a>
    </div>
  );
}