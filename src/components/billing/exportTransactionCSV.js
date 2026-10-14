export default function exportTransactionCSV(transactions) {
  const headers = ["Date", "Type", "Description", "Amount (credits)", "Status"];
  const rows = transactions.map(tx => [
    tx.created_date ? new Date(tx.created_date).toISOString() : "",
    tx.type || "",
    tx.description || "",
    ((tx.amount || 0) / 100).toFixed(4),
    tx.status || "",
  ]);
  const csv = [headers, ...rows].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `hudby-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}