import TransactionHistory from "@/components/billing/TransactionHistory";
import useTransactionHistory from "@/components/billing/useTransactionHistory";
import exportTransactionCSV from "@/components/billing/exportTransactionCSV";

export default function SettingsTransactionHistory() {
  const history = useTransactionHistory();
  return (
    <div className="relative min-w-0">
      <TransactionHistory {...history} onExport={() => exportTransactionCSV(history.transactions)} className="h-[400px] md:absolute md:inset-0 md:h-auto" />
    </div>
  );
}