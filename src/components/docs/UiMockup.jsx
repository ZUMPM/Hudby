// Lightweight CSS mockups of the actual Hudby interface — recognizable,
// not pixel-perfect. Used inside DocsFigure wrappers in docs pages.
import {
  Plug, Bot, Link2, Mic, Zap, ArrowUp, MessageSquare, Plus,
  FileCode, ChevronRight, Wrench, ToggleRight, Check,
  Brain, Sparkles, Wallet, CreditCard, ArrowRightLeft, KeyRound,
  Globe, FileText, BookOpen, Users, Gift, TrendingUp,
} from "lucide-react";

function IconBtn({ icon: Icon, active }) {
  return (
    <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-surface-3-rgb),0.5)" }}>
      <Icon size={12} className={active ? "" : "hudby-muted"} style={active ? { color: "rgb(var(--hudby-accent-rgb))" } : undefined} />
    </div>
  );
}

// ── Chat composer ──
export function ChatComposerFigure() {
  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-2xl border p-3" style={{
        background: "rgba(var(--hudby-surface-rgb),0.6)",
        border: "1px solid rgba(var(--hudby-border-rgb),0.3)",
      }}>
        <div className="hudby-muted py-2 text-[13px]">Ask anything...</div>
        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-1">
            <IconBtn icon={Plug} />
            <IconBtn icon={Bot} />
            <IconBtn icon={Link2} />
          </div>
          <div className="flex items-center gap-1">
            <IconBtn icon={Mic} />
            <div className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium" style={{ background: "rgba(var(--hudby-surface-3-rgb),0.5)" }}>
              <Zap size={11} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              <span className="hudby-text">Flash</span>
            </div>
            <div className="hudby-glass-btn h-7 w-7 p-0"><ArrowUp size={12} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── App layout (sidebar + messages + composer) ──
function ChatItem({ active }) {
  return (
    <div className="flex items-center gap-1.5 rounded-md px-2 py-1.5" style={{
      background: active ? "rgba(var(--hudby-accent-rgb),0.08)" : "transparent",
    }}>
      <MessageSquare size={9} style={active ? { color: "rgb(var(--hudby-accent-rgb))" } : undefined} className={active ? "" : "hudby-muted"} />
      <div className="h-1.5 flex-1 rounded-full" style={{ background: active ? "rgba(var(--hudby-text-rgb),0.5)" : "rgba(var(--hudby-muted-rgb),0.3)" }} />
    </div>
  );
}

function MsgBubble({ user }) {
  return (
    <div className={`flex ${user ? "justify-end" : "justify-start"}`}>
      <div className="max-w-[70%] rounded-lg px-2.5 py-1.5" style={
        user
          ? { background: "linear-gradient(135deg,rgba(139,92,246,0.9),rgba(109,40,217,0.8))" }
          : { background: "rgba(var(--hudby-surface-2-rgb),0.8)", border: "1px solid rgba(var(--hudby-border-rgb),0.3)" }
      }>
        <div className="h-1.5 w-20 rounded-full" style={{ background: user ? "rgba(255,255,255,0.5)" : "rgba(var(--hudby-muted-rgb),0.4)" }} />
      </div>
    </div>
  );
}

export function AppLayoutFigure() {
  return (
    <div className="flex overflow-hidden rounded-xl border" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.4)", height: "260px" }}>
      {/* Sidebar */}
      <div className="w-[130px] shrink-0 border-r p-2.5" style={{ background: "rgba(var(--hudby-surface-2-rgb),0.5)", borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
        <div className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] font-medium" style={{ background: "rgba(var(--hudby-accent-rgb),0.08)", color: "rgb(var(--hudby-accent-rgb))" }}>
          <Plus size={10} /> New chat
        </div>
        <div className="mt-3 space-y-1.5">
          <ChatItem active />
          <ChatItem />
          <ChatItem />
          <ChatItem />
        </div>
      </div>
      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 space-y-2.5 p-3">
          <MsgBubble user />
          <MsgBubble />
          <MsgBubble user />
        </div>
        <div className="p-2.5">
          <div className="rounded-xl border p-2" style={{ background: "rgba(var(--hudby-surface-rgb),0.5)", borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
            <div className="hudby-muted text-[10px]">Ask anything...</div>
            <div className="mt-1.5 flex justify-end">
              <div className="hudby-glass-btn h-5 w-5 p-0"><ArrowUp size={9} /></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Code builder split layout ──
export function CodeBuilderFigure() {
  return (
    <div className="overflow-hidden rounded-xl border" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.4)" }}>
      {/* Top bar */}
      <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
        <div className="flex items-center gap-0.5 rounded-lg p-0.5" style={{ background: "rgba(var(--hudby-surface-3-rgb),0.5)" }}>
          <div className="rounded-md px-2 py-1 text-[10px] font-medium" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>Builder</div>
          <div className="rounded-md px-2 py-1 text-[10px] hudby-muted">Code</div>
        </div>
        <div className="flex-1" />
        <div className="rounded-md px-2 py-1 text-[10px] hudby-muted" style={{ background: "rgba(var(--hudby-surface-3-rgb),0.5)" }}>Projects ▾</div>
      </div>
      {/* Split panels */}
      <div className="flex" style={{ height: "200px" }}>
        {/* Chat */}
        <div className="w-[130px] shrink-0 border-r p-2.5 space-y-2" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
          <div className="flex justify-end">
            <div className="max-w-[80%] rounded-lg px-2 py-1" style={{ background: "linear-gradient(135deg,rgba(139,92,246,0.9),rgba(109,40,217,0.8))" }}>
              <div className="h-1 w-16 rounded-full" style={{ background: "rgba(255,255,255,0.5)" }} />
            </div>
          </div>
          <div className="flex justify-start">
            <div className="max-w-[80%] rounded-lg px-2 py-1" style={{ background: "rgba(var(--hudby-surface-2-rgb),0.8)", border: "1px solid rgba(var(--hudby-border-rgb),0.3)" }}>
              <div className="h-1 w-20 rounded-full" style={{ background: "rgba(var(--hudby-muted-rgb),0.4)" }} />
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[9px] hudby-muted">
            <div className="flex h-4 w-4 items-center justify-center rounded" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <FileCode size={8} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <span>Generating...</span>
          </div>
        </div>
        {/* Preview */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1.5 border-b px-3 py-1.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
            <div className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
            <span className="text-[9px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>Live</span>
            <span className="hudby-muted text-[9px]">my-app.netlify.app</span>
          </div>
          <div className="flex-1 p-4" style={{ background: "rgba(var(--hudby-surface-rgb),0.3)" }}>
            <div className="mx-auto max-w-[100px] space-y-1.5">
              <div className="h-2 w-3/4 rounded" style={{ background: "rgba(var(--hudby-accent-rgb),0.3)" }} />
              <div className="h-1 w-full rounded" style={{ background: "rgba(var(--hudby-muted-rgb),0.2)" }} />
              <div className="h-1 w-5/6 rounded" style={{ background: "rgba(var(--hudby-muted-rgb),0.2)" }} />
              <div className="mt-2 h-4 rounded" style={{ background: "rgba(var(--hudby-accent-rgb),0.15)" }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Connector flow ──
export function ConnectorFlowFigure() {
  const steps = [
    { icon: Plug, label: "Connect", desc: "Authenticate", color: "var(--hudby-accent-rgb)" },
    { icon: ToggleRight, label: "Activate", desc: "Toggle in chat", color: "var(--hudby-accent-rgb)" },
    { icon: Wrench, label: "Call", desc: "AI uses tool", color: "var(--hudby-warning-rgb)" },
    { icon: Check, label: "Result", desc: "Response returned", color: "var(--hudby-success-rgb)" },
  ];
  return (
    <div className="flex items-center justify-between gap-1">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center gap-1">
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `rgba(${s.color},0.1)`, border: `1px solid rgba(${s.color},0.2)` }}>
              <s.icon size={18} style={{ color: `rgb(${s.color})` }} />
            </div>
            <div className="text-center">
              <div className="hudby-text-bright text-[11px] font-semibold">{s.label}</div>
              <div className="hudby-muted text-[10px]">{s.desc}</div>
            </div>
          </div>
          {i < steps.length - 1 && <ChevronRight size={16} className="hudby-muted -mt-5" />}
        </div>
      ))}
    </div>
  );
}

// ── Model comparison (Flash vs Pro) ──
export function ModelComparisonFigure() {
  const models = [
    {
      icon: Zap, name: "Flash", tag: "hudby-flash",
      speed: "Fast", cost: "Low", reasoning: "Off",
      color: "var(--hudby-accent-rgb)", tasks: ["Everyday chat", "Drafting", "Quick code", "Summaries"],
      barWidth: "30%",
    },
    {
      icon: Brain, name: "Pro", tag: "hudby-pro",
      speed: "Thorough", cost: "Higher", reasoning: "On",
      color: "var(--hudby-accent-deep-rgb)", tasks: ["Complex code", "Multi-step reasoning", "Math & logic", "Deep analysis"],
      barWidth: "85%",
    },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {models.map((m) => (
        <div key={m.name} className="rounded-xl border p-4" style={{ background: "rgba(var(--hudby-surface-rgb),0.5)", border: `1px solid rgba(${m.color},0.2)` }}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `rgba(${m.color},0.1)` }}>
              <m.icon size={18} style={{ color: `rgb(${m.color})` }} />
            </div>
            <div>
              <div className="hudby-text-bright text-[14px] font-semibold">{m.name}</div>
              <div className="hudby-mono hudby-muted text-[10px]">{m.tag}</div>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {[["Speed", m.speed], ["Cost", m.cost], ["Thinking", m.reasoning]].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between text-[11px]">
                <span className="hudby-muted">{k}</span>
                <span className="hudby-text font-medium">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-3">
            <div className="hudby-muted mb-1 text-[10px] font-medium uppercase tracking-wide">Capability</div>
            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(var(--hudby-border-rgb),0.4)" }}>
              <div className="h-full rounded-full" style={{ width: m.barWidth, background: `rgb(${m.color})` }} />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {m.tasks.map((t) => (
              <span key={t} className="rounded-md px-1.5 py-0.5 text-[9.5px] font-medium" style={{ background: `rgba(${m.color},0.08)`, color: `rgb(${m.color})` }}>{t}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Credits / wallet flow ──
export function CreditsFlowFigure() {
  const steps = [
    { icon: CreditCard, label: "Top up", desc: "Purchase credits", color: "var(--hudby-accent-rgb)" },
    { icon: Wallet, label: "Wallet", desc: "Balance held", color: "var(--hudby-accent-rgb)" },
    { icon: Sparkles, label: "AI request", desc: "Tokens consumed", color: "var(--hudby-warning-rgb)" },
    { icon: TrendingUp, label: "Deducted", desc: "Fraction of a credit", color: "var(--hudby-success-rgb)" },
  ];
  return (
    <div className="flex items-center justify-between gap-1">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center gap-1">
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `rgba(${s.color},0.1)`, border: `1px solid rgba(${s.color},0.2)` }}>
              <s.icon size={18} style={{ color: `rgb(${s.color})` }} />
            </div>
            <div className="text-center">
              <div className="hudby-text-bright text-[11px] font-semibold">{s.label}</div>
              <div className="hudby-muted text-[10px]">{s.desc}</div>
            </div>
          </div>
          {i < steps.length - 1 && <ChevronRight size={16} className="hudby-muted -mt-5" />}
        </div>
      ))}
    </div>
  );
}

// ── Bot architecture ──
export function BotArchitectureFigure() {
  return (
    <div className="mx-auto max-w-md rounded-xl border p-4" style={{ background: "rgba(var(--hudby-surface-rgb),0.5)", border: "1px solid rgba(var(--hudby-border-rgb),0.3)" }}>
      <div className="flex items-center gap-2.5 border-b pb-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.3)" }}>
        <div className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Bot size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div>
          <div className="hudby-text-bright text-[13px] font-semibold">Custom Bot</div>
          <div className="hudby-muted text-[10px]">Persona + knowledge + tools</div>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {[
          { icon: Sparkles, label: "Identity & instructions", desc: "Role, purpose, response style", color: "var(--hudby-accent-rgb)" },
          { icon: BookOpen, label: "Knowledge documents", desc: "Files and reference text", color: "var(--hudby-warning-rgb)" },
          { icon: Link2, label: "Reference links", desc: "URLs as context", color: "var(--hudby-warning-rgb)" },
          { icon: Plug, label: "Connected tools", desc: "Connectors the bot can use", color: "var(--hudby-success-rgb)" },
          { icon: Globe, label: "Preferred language", desc: "Fixed reply language", color: "var(--hudby-accent-deep-rgb)" },
        ].map((row) => (
          <div key={row.label} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2" style={{ background: `rgba(${row.color},0.05)`, border: `1px solid rgba(${row.color},0.12)` }}>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `rgba(${row.color},0.1)` }}>
              <row.icon size={13} style={{ color: `rgb(${row.color})` }} />
            </div>
            <div className="min-w-0">
              <div className="hudby-text text-[11px] font-medium">{row.label}</div>
              <div className="hudby-muted text-[9.5px]">{row.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Affiliate referral flow ──
export function ReferralFlowFigure() {
  const steps = [
    { icon: Link2, label: "Share link", desc: "Your referral URL", color: "var(--hudby-accent-rgb)" },
    { icon: Users, label: "Signup", desc: "New user joins", color: "var(--hudby-accent-rgb)" },
    { icon: CreditCard, label: "They pay", desc: "Purchase credits", color: "var(--hudby-warning-rgb)" },
    { icon: Gift, label: "You earn", desc: "50% recurring", color: "var(--hudby-success-rgb)" },
  ];
  return (
    <div className="flex items-center justify-between gap-1">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center gap-1">
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `rgba(${s.color},0.1)`, border: `1px solid rgba(${s.color},0.2)` }}>
              <s.icon size={18} style={{ color: `rgb(${s.color})` }} />
            </div>
            <div className="text-center">
              <div className="hudby-text-bright text-[11px] font-semibold">{s.label}</div>
              <div className="hudby-muted text-[10px]">{s.desc}</div>
            </div>
          </div>
          {i < steps.length - 1 && <ChevronRight size={16} className="hudby-muted -mt-5" />}
        </div>
      ))}
    </div>
  );
}

// ── API request flow ──
export function ApiRequestFlowFigure() {
  const steps = [
    { icon: KeyRound, label: "API key", desc: "hudby_live_...", color: "var(--hudby-accent-rgb)" },
    { icon: ArrowRightLeft, label: "Request", desc: "OpenAI / Anthropic", color: "var(--hudby-accent-rgb)" },
    { icon: Sparkles, label: "Hudby AI", desc: "Processes prompt", color: "var(--hudby-warning-rgb)" },
    { icon: FileText, label: "Response", desc: "Compatible format", color: "var(--hudby-success-rgb)" },
  ];
  return (
    <div className="flex items-center justify-between gap-1">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center gap-1">
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `rgba(${s.color},0.1)`, border: `1px solid rgba(${s.color},0.2)` }}>
              <s.icon size={18} style={{ color: `rgb(${s.color})` }} />
            </div>
            <div className="text-center">
              <div className="hudby-text-bright text-[11px] font-semibold">{s.label}</div>
              <div className="hudby-muted text-[10px]">{s.desc}</div>
            </div>
          </div>
          {i < steps.length - 1 && <ChevronRight size={16} className="hudby-muted -mt-5" />}
        </div>
      ))}
    </div>
  );
}