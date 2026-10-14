import { ChevronLeft, ChevronRight } from "lucide-react";
import GlassButton from "@/components/connectors/GlassButton";

export default function ApiKeyPagination({ page, hasMore, loading, onPage }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <GlassButton variant="ghost" onClick={() => onPage(page - 1)} disabled={page === 0 || loading} className="px-2.5 py-1.5 text-[12px] disabled:opacity-30"><ChevronLeft size={13} />Previous</GlassButton>
      <span className="hudby-muted text-[12px]">Page {page + 1}</span>
      <GlassButton variant="ghost" onClick={() => onPage(page + 1)} disabled={!hasMore || loading} className="px-2.5 py-1.5 text-[12px] disabled:opacity-30">Next<ChevronRight size={13} /></GlassButton>
    </div>
  );
}