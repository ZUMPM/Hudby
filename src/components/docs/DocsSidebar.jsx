import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { docsNav } from "@/data/docs";
import { ChevronDown } from "lucide-react";

export default function DocsSidebar() {
  const location = useLocation();
  const currentSlug = location.pathname.replace(/^\/docs\/?/, "");

  // Default: all categories open. Track which are collapsed.
  const [collapsed, setCollapsed] = useState({});

  const toggle = (cat) => setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));

  return (
    <nav className="hudby-docs-nav hudby-scroll p-4">
      {docsNav.map((cat) => {
        const isCollapsed = collapsed[cat.category];
        return (
          <div key={cat.category} className="mb-5">
            <button
              onClick={() => toggle(cat.category)}
              className="hudby-muted hover:hudby-text flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider transition-colors"
            >
              {cat.category}
              <ChevronDown size={13} className={`transition-transform ${isCollapsed ? "-rotate-90" : ""}`} />
            </button>
            {!isCollapsed && (
              <ul className="mt-2 space-y-0.5">
                {cat.items.map((item) => {
                  const active = currentSlug === item.slug;
                  return (
                    <li key={item.slug}>
                      <Link
                        to={`/docs/${item.slug}`}
                        className={`block rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                          active
                            ? "font-medium"
                            : "hudby-muted hover:hudby-text hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]"
                        }`}
                        style={active ? { background: "rgba(var(--hudby-accent-rgb),0.08)", color: "rgb(var(--hudby-accent-rgb))" } : undefined}
                      >
                        {item.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}