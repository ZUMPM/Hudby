import { useState, useEffect } from "react";
import { Outlet, useLocation, Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import DocsSidebar from "./DocsSidebar";
import DocsSearch from "./DocsSearch";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import "./Docs.css";

export default function DocsLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  return (
    <div className="hudby-docs-layout hudby-bg min-h-screen">
      {/* Top bar */}
      <header
        className="hudby-docs-header hudby-border sticky top-0 z-40 border-b backdrop-blur-xl"
        style={{ background: "rgba(var(--hudby-bg-rgb),0.82)" }}
      >
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 lg:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="hudby-muted hover:hudby-text hudby-surface-2 hudby-border flex h-8 w-8 items-center justify-center rounded-lg border lg:hidden"
          >
            <Menu size={16} />
          </button>
          <Link to="/docs" className="flex items-center gap-2">
            <HudbyLogo size={24} />
            <span className="hudby-text-bright text-[15px] font-semibold tracking-tight">Hudby Docs</span>
          </Link>
          <div className="hidden flex-1 justify-center md:flex">
            <DocsSearch />
          </div>
          <div className="flex-1 md:hidden" />
          <Link
            to="/"
            className="hudby-muted hover:hudby-text hudby-surface-2 hudby-border hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors sm:flex"
          >
            Go to app
          </Link>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px]">
        {/* Sidebar — desktop */}
        <aside className="hudby-docs-sidebar hudby-scroll hudby-border sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[260px] shrink-0 overflow-y-auto border-r lg:block">
          <DocsSidebar />
        </aside>

        {/* Sidebar — mobile drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
            <div className="hudby-bg hudby-border absolute left-0 top-0 h-full w-[280px] overflow-y-auto border-r">
              <div className="flex items-center justify-between px-4 py-3.5">
                <Link to="/docs" className="flex items-center gap-2">
                  <HudbyLogo size={22} />
                  <span className="hudby-text-bright text-[14px] font-semibold">Docs</span>
                </Link>
                <button onClick={() => setSidebarOpen(false)} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-md">
                  <X size={18} />
                </button>
              </div>
              <DocsSidebar />
            </div>
          </div>
        )}

        {/* Main content */}
        <main className="hudby-docs-main min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}