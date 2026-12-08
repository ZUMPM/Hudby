import { useEffect, useState } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import { Link, useLocation } from "react-router-dom";
import { getAdjacent } from "@/data/docs";
import { ChevronRight, ArrowLeft, ArrowRight } from "lucide-react";

export default function DocsPage({ title, description, category, slug, sections, children }) {
  const [activeSection, setActiveSection] = useState("");
  const location = useLocation();
  const adjacent = getAdjacent(slug);

  useEffect(() => {
    if (!sections?.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActiveSection(e.target.id);
        });
      },
      { rootMargin: "-80px 0px -70% 0px" }
    );
    sections.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [sections, location.pathname]);

  return (
    <div className="hudby-docs-article mx-auto max-w-3xl px-6 py-10 lg:px-8 lg:py-12">
      {/* Breadcrumbs */}
      <nav className="mb-6 flex items-center gap-1 text-[12px]">
        <Link to="/docs" className="hudby-muted hover:hudby-text transition-colors">Docs</Link>
        <ChevronRight size={11} className="hudby-muted" />
        <span className="hudby-muted">{category}</span>
        <ChevronRight size={11} className="hudby-muted" />
        <span className="hudby-text font-medium">{title}</span>
      </nav>

      {/* Header */}
      <header className="mb-8">
        <AnimatedPageTitle text={title} fontSize={28} className="hudby-text-bright text-[28px] font-semibold tracking-tight" />
        {description && <p className="hudby-muted mt-2.5 text-[15px] leading-relaxed">{description}</p>}
      </header>

      {/* Content + TOC */}
      <div className="flex gap-12">
        <div className="min-w-0 flex-1">
          {children}
        </div>
        {sections?.length > 0 && (
          <aside className="hidden w-[180px] shrink-0 xl:block">
            <div className="sticky top-20">
              <p className="hudby-muted mb-3 text-[11px] font-semibold uppercase tracking-wider">On this page</p>
              <ul className="space-y-1.5 border-l" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
                {sections.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className={`-ml-px block border-l py-0.5 pl-3 text-[12.5px] transition-colors ${
                        activeSection === s.id
                          ? "hudby-text-bright font-medium"
                          : "hudby-muted hover:hudby-text"
                      }`}
                      style={activeSection === s.id ? { borderColor: "rgb(var(--hudby-accent-rgb))" } : { borderColor: "transparent" }}
                    >
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>

      {/* Prev/Next */}
      {(adjacent.prev || adjacent.next) && (
        <nav className="hudby-border mt-14 flex items-stretch justify-between gap-4 border-t pt-6">
          {adjacent.prev ? (
            <Link
              to={`/docs/${adjacent.prev.slug}`}
              className="hudby-surface-2 hudby-border group flex flex-1 flex-col rounded-lg border p-3.5 transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
            >
              <span className="hudby-muted flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider">
                <ArrowLeft size={11} /> Previous
              </span>
              <span className="hudby-text-bright mt-1 text-[13.5px] font-medium">{adjacent.prev.title}</span>
            </Link>
          ) : <div className="flex-1" />}
          {adjacent.next ? (
            <Link
              to={`/docs/${adjacent.next.slug}`}
              className="hudby-surface-2 hudby-border group flex flex-1 flex-col items-end rounded-lg border p-3.5 text-right transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
            >
              <span className="hudby-muted flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider">
                Next <ArrowRight size={11} />
              </span>
              <span className="hudby-text-bright mt-1 text-[13.5px] font-medium">{adjacent.next.title}</span>
            </Link>
          ) : <div className="flex-1" />}
        </nav>
      )}
    </div>
  );
}

// Reusable heading + content helpers for consistent article styling.
export function H2({ id, children }) {
  return (
    <h2 id={id} className="hudby-text-bright mt-10 mb-3 scroll-mt-20 text-[20px] font-semibold tracking-tight">
      {children}
    </h2>
  );
}

export function H3({ children }) {
  return <h3 className="hudby-text-bright mt-6 mb-2 scroll-mt-20 text-[16px] font-semibold">{children}</h3>;
}

export function P({ children }) {
  return <p className="hudby-text mt-3 text-[14.5px] leading-relaxed">{children}</p>;
}

export function UL({ children }) {
  return <ul className="mt-3 space-y-2">{children}</ul>;
}

export function LI({ children }) {
  return (
    <li className="hudby-text flex gap-2.5 text-[14.5px] leading-relaxed">
      <span className="mt-2 h-1 w-1 shrink-0 rounded-full" style={{ background: "rgb(var(--hudby-muted-rgb))" }} />
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  );
}

export function InlineCode({ children }) {
  return (
    <code className="hudby-mono hudby-surface-2 hudby-border rounded px-1.5 py-0.5 text-[12px]">{children}</code>
  );
}