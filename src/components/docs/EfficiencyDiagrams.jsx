// Custom diagrams for the AI Efficiency docs page.
// All visuals are qualitative — no invented statistics or measured claims.
import { motion } from "framer-motion";
import { Cpu, Server, Zap, Cloud, ArrowRight, Leaf, TrendingDown } from "lucide-react";

// ── Task complexity spectrum ──
// Shows that the majority of real-world tasks fall in the "efficient" zone.
export function TaskSpectrumDiagram() {
  return (
    <div>
      {/* Spectrum bar */}
      <div className="relative h-3 overflow-hidden rounded-full" style={{
        background: "linear-gradient(90deg, rgba(52,211,153,0.25), rgba(139,92,246,0.25), rgba(239,68,68,0.25))",
      }}>
        <motion.div
          initial={{ width: 0 }}
          whileInView={{ width: "82%" }}
          viewport={{ once: true }}
          transition={{ duration: 1, ease: "easeOut" }}
          className="absolute left-0 top-0 h-full rounded-l-full"
          style={{ background: "linear-gradient(90deg, rgba(52,211,153,0.45), rgba(139,92,246,0.3))" }}
        />
        {/* Divider line */}
        <div className="absolute top-0 h-full w-px" style={{ left: "82%", background: "rgba(var(--hudby-muted-rgb),0.4)" }} />
      </div>
      {/* Labels */}
      <div className="mt-3 flex justify-between text-[11px]">
        <div className="flex items-center gap-1.5" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
          <div className="h-2 w-2 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
          Everyday tasks — handled efficiently
        </div>
        <div className="flex items-center gap-1.5" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
          Complex reasoning — fewer cases
          <div className="h-2 w-2 rounded-full" style={{ background: "rgb(var(--hudby-danger-rgb))" }} />
        </div>
      </div>
      {/* Task examples */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {["Questions", "Drafting", "Code snippets", "Summaries", "Translation", "Brainstorming"].map((t) => (
          <span key={t} className="rounded-md px-2 py-1 text-[10.5px] font-medium" style={{ background: "rgba(var(--hudby-success-rgb),0.08)", color: "rgb(var(--hudby-success-rgb))" }}>
            {t}
          </span>
        ))}
        <span className="rounded-md px-2 py-1 text-[10.5px] font-medium" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
          Novel research
        </span>
      </div>
    </div>
  );
}

// ── Resource comparison ──
// Conceptual comparison — no specific numbers, just relative scale.
export function ResourceComparisonDiagram() {
  const metrics = ["Compute", "Energy", "Cost"];
  return (
    <div>
      <div className="flex items-end justify-center gap-10" style={{ height: "170px" }}>
        {/* Large model */}
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-end gap-2">
            {metrics.map((m, i) => (
              <motion.div
                key={m}
                initial={{ height: 0 }}
                whileInView={{ height: `${150 - i * 15}` }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: "easeOut", delay: i * 0.08 }}
                className="w-9 rounded-t-md"
                style={{ background: "linear-gradient(180deg, rgba(239,68,68,0.55), rgba(239,68,68,0.15))" }}
              />
            ))}
          </div>
          <span className="text-[11px] font-semibold" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>Resource-intensive</span>
        </div>
        {/* Efficient model */}
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-end gap-2">
            {metrics.map((m, i) => (
              <motion.div
                key={m}
                initial={{ height: 0 }}
                whileInView={{ height: `${45 - i * 5}` }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: "easeOut", delay: 0.3 + i * 0.08 }}
                className="w-9 rounded-t-md"
                style={{ background: "linear-gradient(180deg, rgba(52,211,153,0.55), rgba(52,211,153,0.15))" }}
              />
            ))}
          </div>
          <span className="text-[11px] font-semibold" style={{ color: "rgb(var(--hudby-success-rgb))" }}>Efficient</span>
        </div>
      </div>
      {/* Legend */}
      <div className="mt-4 flex justify-center gap-4 text-[10px] hudby-muted">
        {metrics.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </div>
  );
}

// ── Energy flow ──
// Shows the chain from AI request to carbon, with the reduction point marked.
export function EnergyFlowDiagram() {
  const steps = [
    { icon: Cpu, label: "AI Request", sub: "Inference" },
    { icon: Server, label: "Data Center", sub: "GPUs & cooling" },
    { icon: Zap, label: "Electricity", sub: "Power grid" },
    { icon: Cloud, label: "Emissions", sub: "Carbon footprint" },
  ];
  return (
    <div>
      {/* Reduction callout */}
      <div className="mb-3 flex items-center justify-center gap-2 text-[11px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
        <TrendingDown size={13} />
        <span>Efficient models reduce computation here</span>
      </div>
      {/* Flow */}
      <div className="flex items-center justify-between gap-1">
        {steps.map((s, i) => (
          <div key={s.label} className="flex flex-1 items-center">
            <div className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{
                background: i === 0 ? "rgba(var(--hudby-success-rgb),0.12)" : "rgba(var(--hudby-surface-3-rgb),0.5)",
                border: i === 0 ? "1px solid rgba(var(--hudby-success-rgb),0.3)" : "1px solid rgba(var(--hudby-border-rgb),0.3)",
              }}>
                <s.icon size={18} style={i === 0 ? { color: "rgb(var(--hudby-success-rgb))" } : undefined} className={i === 0 ? "" : "hudby-muted"} />
              </div>
              <div className="text-center">
                <div className="hudby-text-bright text-[11px] font-semibold">{s.label}</div>
                <div className="hudby-muted text-[10px]">{s.sub}</div>
              </div>
            </div>
            {i < steps.length - 1 && (
              <ArrowRight size={14} className="hudby-muted -mt-5 shrink-0" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Comparison table ──
export function EfficiencyComparisonTable() {
  const rows = [
    { label: "Compute per response", efficient: "Significantly less", heavy: "Substantially more" },
    { label: "Energy per response", efficient: "Lower", heavy: "Higher" },
    { label: "Response speed", efficient: "Faster", heavy: "Slower" },
    { label: "Cost per response", efficient: "Lower", heavy: "Higher" },
    { label: "Best suited for", efficient: "Everyday tasks (majority of use)", heavy: "Complex reasoning (minority)" },
    { label: "Accessibility", efficient: "Broad — affordable for more users", heavy: "Narrow — premium pricing" },
    { label: "Footprint per interaction", efficient: "Smaller", heavy: "Larger" },
  ];
  return (
    <div className="my-6 overflow-hidden rounded-xl border" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.4)" }}>
      {/* Header */}
      <div className="grid grid-cols-3 border-b" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
        <div className="hudby-muted p-3 text-[11px] font-semibold uppercase tracking-wider">Dimension</div>
        <div className="flex items-center gap-1.5 p-3 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
          <Leaf size={12} /> Efficient models
        </div>
        <div className="p-3 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
          Resource-intensive
        </div>
      </div>
      {/* Rows */}
      {rows.map((r, i) => (
        <div key={r.label} className="grid grid-cols-3 border-b last:border-0" style={{
          borderColor: "rgba(var(--hudby-border-rgb),0.2)",
          background: i % 2 ? "rgba(var(--hudby-surface-2-rgb),0.3)" : "transparent",
        }}>
          <div className="hudby-text p-3 text-[12.5px] font-medium">{r.label}</div>
          <div className="hudby-text p-3 text-[12.5px]" style={{ background: "rgba(var(--hudby-success-rgb),0.04)" }}>{r.efficient}</div>
          <div className="hudby-muted p-3 text-[12.5px]">{r.heavy}</div>
        </div>
      ))}
    </div>
  );
}