import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export default function useTransactionHistory() {
  const [txPage, setTxPage] = useState(0);
  const [cursors, setCursors] = useState([null]);
  const cursor = cursors[txPage];
  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["settings-transaction-history", cursor],
    queryFn: () => base44.entities.Transaction.filter({}, { sort: "-created_date", limit: 20, ...(cursor ? { cursor } : {}) }),
    staleTime: 30000,
  });
  const goToPage = (index) => {
    if (isFetching || index < 0) return;
    if (index > txPage) {
      if (!data?.has_more || !data.next_cursor) return;
      setCursors(previous => { const next = [...previous]; next[index] = data.next_cursor; return next; });
    }
    setTxPage(index);
  };
  return { transactions: data?.items || [], txPage, hasMore: !!data?.has_more, pageLoading: isFetching, loading: isPending, error, onRetry: refetch, goToPage };
}