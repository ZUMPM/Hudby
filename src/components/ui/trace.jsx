import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import "./trace.css";

/** @param {any} props */
function Trace(props) {
  const { className, status, children, ...rest } = props;
  return (
    <div
      data-slot="trace"
      className={cn("hudby-trace flex w-full min-w-0 flex-col", className)}
      {...rest}
    />
  );
}

/** @param {any} props */
function TraceLine(props) {
  const { className, status, children, ...rest } = props;
  return (
    <span
      data-slot="trace-line"
      data-status={status}
      className={cn(
        "hudby-trace-line flex w-fit max-w-full min-w-0 items-center gap-2 text-left text-muted-foreground transition-colors in-[a,button]:cursor-pointer in-[a:hover,button:hover]:text-foreground data-[status=error]:text-destructive data-[status=pending]:opacity-60 data-[status=running]:*:data-[slot=trace-title]:hudby-trace-shimmer",
        className
      )}
      {...rest}
    />
  );
}

/** @param {any} props */
function TraceIcon(props) {
  const { className, status, children, ...rest } = props;
  return (
    <span
      data-slot="trace-icon"
      aria-hidden="true"
      className={cn("hudby-trace-icon flex shrink-0 items-center justify-center [&_svg]:pointer-events-none", className)}
      {...rest}
    />
  );
}

/** @param {any} props */
function TraceTitle(props) {
  const { className, status, children, ...rest } = props;
  return (
    <span
      data-slot="trace-title"
      className={cn("hudby-trace-title min-w-0 truncate", className)}
      {...rest}
    />
  );
}

/** @param {any} props */
function TraceDescription(props) {
  const { className, status, children, ...rest } = props;
  return (
    <span
      data-slot="trace-description"
      className={cn("hudby-trace-description shrink-0 tabular-nums text-muted-foreground/70", className)}
      {...rest}
    />
  );
}

/** @param {any} props */
function TraceCollapsible(props) {
  const { className, status, children, ...rest } = props;
  return (
    <CollapsiblePrimitive.Root
      data-slot="trace-collapsible"
      className={cn("hudby-trace-collapsible flex w-full min-w-0 flex-col", className)}
      {...rest}
    />
  );
}

/** @param {any} props */
function TraceCollapsibleTrigger(props) {
  const { className, status, children, ...rest } = props;
  return (
    <CollapsiblePrimitive.Trigger
      data-slot="trace-collapsible-trigger"
      className={cn(
        "hudby-trace-collapsible-trigger group/trace-trigger flex w-fit max-w-full min-w-0 cursor-pointer items-center gap-2 text-left text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      {...rest}
    >
      {children}
      <TraceIcon className="transition-transform group-aria-expanded/trace-trigger:rotate-90">
        <ChevronRight size={14} />
      </TraceIcon>
    </CollapsiblePrimitive.Trigger>
  );
}

function TraceCollapsibleContent({ className = undefined, children = undefined, ...props }) {
  return (
    <CollapsiblePrimitive.Content
      data-slot="trace-collapsible-content"
      className="hudby-trace-collapsible-content min-w-0 overflow-hidden data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up"
      {...rest}
    >
      <div
        data-slot="trace-collapsible-content-inner"
        className={cn("hudby-trace-collapsible-content-inner min-w-0 break-words text-muted-foreground", className)}
      >
        {children}
      </div>
    </CollapsiblePrimitive.Content>
  );
}

export {
  Trace,
  TraceLine,
  TraceIcon,
  TraceTitle,
  TraceDescription,
  TraceCollapsible,
  TraceCollapsibleTrigger,
  TraceCollapsibleContent,
};
