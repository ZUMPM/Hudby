import { Link } from "react-router-dom";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import { Search, ArrowRight, MessageSquare, Bot, Code2, Plug, Key, Wallet, Settings, Cpu, LifeBuoy, Gift, Leaf } from "lucide-react";
import { docsNav, allDocs } from "@/data/docs";
import DocsSearch from "@/components/docs/DocsSearch";
import HudbyLogo from "@/components/hudby/HudbyLogo";

const CATEGORY_ICONS = {
  "Getting Started": Search,
  "Core Features": MessageSquare,
  "Integrations": Plug,
  "Account": Settings,
  "Our Approach": Leaf,
  "Reference": Cpu,
};

const POPULAR = [
  { slug: "getting-started", title: "Introduction", icon: Search, desc: "Learn what Hudby is and take your first steps." },
  { slug: "chat", title: "Using Chat", icon: MessageSquare, desc: "Start conversations, switch models, and use connectors." },
  { slug: "connectors", title: "Connectors", icon: Plug, desc: "Connect external services and tools to your AI." },
  { slug: "ai-efficiency", title: "AI Efficiency", icon: Leaf, desc: "Why Hudby chooses smarter, more efficient AI." },
];

export default function DocsLanding() {
  return (
    <div className="hudby-docs-landing">
      {/* Hero */}
      <div className="hudby-border border-b">
        <div className="mx-auto max-w-3xl px-6 py-16 text-center lg:py-20">
          <div className="mb-5 flex justify-center">
            <HudbyLogo size={44} />
          </div>
          <AnimatedPageTitle text="Hudby Documentation" fontSize={40} align="center" className="hudby-text-bright text-[34px] font-semibold tracking-tight sm:text-[40px]" />
          <p className="hudby-muted mx-auto mt-3 max-w-xl text-[15px] leading-relaxed">
            Everything you need to understand and use Hudby — from your first chat to building apps,
            configuring bots, and integrating via API.
          </p>
          <div className="mx-auto mt-7 flex max-w-lg justify-center">
            <DocsSearch />
          </div>
        </div>
      </div>

      {/* Popular guides */}
      <div className="mx-auto max-w-3xl px-6 py-12 lg:px-8">
        <h2 className="hudby-text-bright text-[18px] font-semibold tracking-tight">Popular guides</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {POPULAR.map((g) => {
            const Icon = g.icon;
            return (
              <Link
                key={g.slug}
                to={`/docs/${g.slug}`}
                className="hudby-surface hudby-border group flex items-start gap-3 rounded-xl border p-4 transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}>
                  <Icon size={17} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="hudby-text-bright text-[14px] font-semibold">{g.title}</div>
                  <div className="hudby-muted mt-0.5 text-[12.5px] leading-relaxed">{g.desc}</div>
                </div>
                <ArrowRight size={15} className="hudby-muted mt-1 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            );
          })}
        </div>

        {/* Categories */}
        <h2 className="hudby-text-bright mt-12 text-[18px] font-semibold tracking-tight">Browse by category</h2>
        <div className="mt-4 space-y-6">
          {docsNav.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.category] || Search;
            return (
              <div key={cat.category}>
                <div className="hudby-muted mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider">
                  <Icon size={13} />
                  {cat.category}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {cat.items.map((item) => (
                    <Link
                      key={item.slug}
                      to={`/docs/${item.slug}`}
                      className="hudby-surface-2 hudby-border group flex items-center justify-between rounded-lg border px-3.5 py-2.5 transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.25)]"
                    >
                      <div className="min-w-0">
                        <div className="hudby-text-bright text-[13.5px] font-medium">{item.title}</div>
                        <div className="hudby-muted truncate text-[12px]">{item.description}</div>
                      </div>
                      <ArrowRight size={14} className="hudby-muted ml-2 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}