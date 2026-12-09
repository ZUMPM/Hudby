import * as Collapsible from "@radix-ui/react-collapsible";
import { ChevronRight, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** A compact, user-safe status disclosure; it never renders private model reasoning. */
/** @param {{ isStreaming?: boolean, label?: string, children?: import("react").ReactNode, className?: string }} props */
export function Reasoning({ isStreaming = false, label, children, className }) {
  return (
    <Collapsible.Root defaultOpen={false} className={cn("hudby-reasoning min-w-0", className)}>
      <Collapsible.Trigger className="group/reasoning inline-flex max-w-full items-center gap-2 rounded-md text-left text-[11px] hudby-muted transition-colors hover:hudby-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {isStreaming
          ? <LoaderCircle size={13} className="shrink-0 animate-spin" aria-hidden="true" />
          : <span className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} aria-hidden="true" /> }
        <span>{isStreaming ? (label || "Working on your response") : "Response status"}</span>
        <ChevronRight size={13} className="shrink-0 transition-transform group-aria-expanded/reasoning:rotate-90" aria-hidden="true" />
      </Collapsible.Trigger>
      <Collapsible.Content className="mt-1.5 overflow-hidden pl-[21px] text-[10px] leading-relaxed hudby-muted">
        {children}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
