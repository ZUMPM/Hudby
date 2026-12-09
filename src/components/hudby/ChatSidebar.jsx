import { useState, useRef, useEffect } from "react";
import {
  Search, Plus, MessageCircle, Pin, Trash2, Check, X,
  MoreHorizontal, Folder, ChevronRight, FolderPlus, Edit3,
} from "lucide-react";
import BotAvatar from "@/components/bots/BotAvatar";
import { useT } from "@/lib/i18n";

export default function ChatSidebar({
  conversations, activeId, onSelect, onNew, onDelete, onRename,
  onTogglePin, onAddToProject, onRemoveFromProject, loading, search, onSearch,
  hasMore = false, loadingMore = false, onLoadMore,
}) {
  const t = useT();
  const searchRef = useRef(null);

  const all = conversations || [];
  const pinned = all.filter((c) => c.pinned);
  const projectChats = all.filter((c) => !c.pinned && c.project_id);
  const rest = all.filter((c) => !c.pinned && !c.project_id);

  const projectMap = new Map();
  projectChats.forEach((c) => {
    if (!projectMap.has(c.project_id)) {
      projectMap.set(c.project_id, { id: c.project_id, name: c.project_name || c.project_id, chats: [] });
    }
    projectMap.get(c.project_id).chats.push(c);
  });
  const projects = [...projectMap.values()];

  const timeGroups = { today: [], yesterday: [], earlier: [] };
  const now = new Date();
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOf(now);
  const yest = today - 86400000;
  rest.forEach((c) => {
    const t = new Date(c.updated_date || c.created_date || Date.now()).getTime();
    if (t >= today) timeGroups.today.push(c);
    else if (t >= yest) timeGroups.yesterday.push(c);
    else timeGroups.earlier.push(c);
  });

  const hasAny = all.length > 0;
  const rowProps = { onSelect, onDelete, onRename, onTogglePin, onAddToProject, onRemoveFromProject, projects };

  return (
    <div className="hudby-chat-sidebar flex h-full flex-col">
      {/* New chat + Search — same line, 50/50 */}
      <div className="flex gap-2 px-3 pt-3">
        <button
          onClick={onNew}
          className="hudby-glass-btn flex-[3] px-2 py-2 text-[13px]"
        >
          <Plus size={15} />
          {t("sidebar.new")}
        </button>
        <div className="hudby-search-wrap relative flex-[7]">
          <Search size={13} className="hudby-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={t("sidebar.search")}
            className="hudby-text hudby-border hudby-surface-2 w-full rounded-xl border py-2 pl-7 pr-12 text-[13px] hudby-search-input placeholder:text-[rgba(var(--hudby-muted-rgb),0.6)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
          />
          <kbd className="hudby-search-shortcut">⌘ K</kbd>
        </div>
      </div>

      {/* History */}
      <div className="sidebar-scroll mt-3 flex-1 overflow-y-auto px-2 pb-4 pt-1">
        {loading ? (
          <div className="space-y-2 px-2 pt-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-7 animate-pulse rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.06)", width: `${85 - i * 12}%` }} />
            ))}
          </div>
        ) : hasAny ? (
          <>
            {pinned.length > 0 && (
              <Section label={t("sidebar.pinned")} icon={<Pin size={10} />}>
                {pinned.map((c) => <ConvRow key={c.id} conv={c} active={activeId === c.id} {...rowProps} />)}
              </Section>
            )}
            {projects.length > 0 && (
              <div className="mb-2">
                <div className="hudby-muted flex items-center gap-1.5 px-2 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider">
                  <Folder size={10} /> {t("sidebar.projects")}
                </div>
                {projects.map((p) => (
                  <ProjectFolder key={p.id} project={p} activeId={activeId} {...rowProps} />
                ))}
              </div>
            )}
            {["today", "yesterday", "earlier"].map((section) =>
              timeGroups[section].length ? (
                <Section key={section} label={t(`sidebar.${section}`)}>
                  {timeGroups[section].map((c) => <ConvRow key={c.id} conv={c} active={activeId === c.id} {...rowProps} />)}
                </Section>
              ) : null
            )}
          </>
        ) : (
          <div className="hudby-border hudby-surface mx-2 mt-3 rounded-xl border px-3.5 py-5 text-center">
            <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <MessageCircle size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <p className="hudby-muted text-[12px] leading-relaxed">{t("sidebar.noChats").split("\n").map((line, i) => <span key={i}>{i > 0 && <br />}{line}</span>)}</p>
          </div>
        )}
        {hasMore && (
          <div className="px-2 pt-2">
            <button type="button" onClick={onLoadMore} disabled={loadingMore}
              className="flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium hudby-border hudby-surface-2 hudby-muted transition-colors hover:hudby-text disabled:cursor-wait disabled:opacity-60">
              {loadingMore ? <><span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" /> Loading chats…</> : "Load more chats"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ label, icon, children }) {
  return (
    <div className="mb-2">
      <div className="hudby-muted flex items-center gap-1.5 px-2 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider">
        {icon} {label}
      </div>
      {children}
    </div>
  );
}

function ProjectFolder({ project, activeId, ...rowProps }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-0.5">
      <button
        onClick={() => setOpen((v) => !v)}
        className="hudby-muted hover:hudby-text flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors"
      >
        <ChevronRight size={12} className={`transition-transform ${open ? "rotate-90" : ""}`} />
        <Folder size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        <span className="flex-1 truncate text-left">{project.name}</span>
        <span className="hudby-muted text-[11px]">{project.chats.length}</span>
      </button>
      {open && (
        <div className="hudby-border ml-3 mt-0.5 border-l pl-1">
          {project.chats.map((c) => (
            <ConvRow key={c.id} conv={c} active={activeId === c.id} {...rowProps} />
          ))}
        </div>
      )}
    </div>
  );
}

function ConvRow({ conv, active, onSelect, onDelete, onRename, onTogglePin, onAddToProject, onRemoveFromProject, projects }) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const [picker, setPicker] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(conv.title);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) { setMenuOpen(false); setPicker(false); }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const openMenu = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const menuHeight = conv.project_id ? 190 : 160;
    const top = r.bottom + menuHeight > window.innerHeight - 12 ? Math.max(12, r.top - menuHeight - 4) : r.bottom + 4;
    setMenuPos({ top, left: Math.max(12, Math.min(r.right - 196, window.innerWidth - 208)) });
    setPicker(false);
    setMenuOpen(true);
  };

  const commit = () => {
    setRenaming(false);
    if (name.trim() && name !== conv.title) onRename?.(conv, name.trim());
  };

  return (
    <div
      onClick={() => !renaming && onSelect?.(conv)}
      className={`hudby-chat-history-item group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
        active ? "hudby-text-bright" : "hudby-muted hover:hudby-text hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
      }`}
      style={active ? { background: "rgba(var(--hudby-accent-rgb),0.10)" } : undefined}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full" style={{ background: "rgb(var(--hudby-accent-rgb))" }} />
      )}
      {conv.bot_image && <BotAvatar image_url={conv.bot_image} name={conv.bot_name} size={20} />}
      {renaming ? (
        <div className="flex flex-1 items-center gap-1">
          <input
            autoFocus value={name} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            onClick={(e) => e.stopPropagation()}
            className="hudby-text hudby-surface-3 hudby-border w-full rounded border bg-transparent px-1.5 py-0.5 text-[13px] focus:outline-none"
          />
          <button onClick={(e) => { e.stopPropagation(); commit(); }} className="text-[rgb(var(--hudby-success-rgb))]"><Check size={13} /></button>
          <button onClick={(e) => { e.stopPropagation(); setRenaming(false); setName(conv.title); }} className="hudby-muted"><X size={13} /></button>
        </div>
      ) : (
        <span className="flex-1 truncate">{conv.bot_name || conv.title || t("sidebar.newChat")}</span>
      )}
      {!renaming && (
        <button
          onClick={openMenu}
          className={`hudby-muted hover:hudby-text flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.1)] transition-opacity ${
            menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
          title={t("sidebar.more")}
        >
          <MoreHorizontal size={15} />
        </button>
      )}
      {menuOpen && menuPos && (
        <div
          ref={menuRef}
          style={{ position: "fixed", top: menuPos.top, left: menuPos.left, width: 180, boxShadow: "0 18px 48px -20px rgba(0,0,0,.72), 0 0 0 1px rgba(255,255,255,.035)" }}
          className="hudby-popover-panel hudby-border hudby-surface z-50 rounded-xl border p-1.5 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {!picker ? (
            <>
              <MenuItem icon={<Pin size={12} />} label={conv.pinned ? t("sidebar.unpin") : t("sidebar.pin")} onClick={() => { setMenuOpen(false); onTogglePin?.(conv); }} />
              <MenuItem icon={<Edit3 size={12} />} label={t("sidebar.editTitle")} onClick={() => { setMenuOpen(false); setRenaming(true); }} />
              <MenuItem icon={<FolderPlus size={12} />} label={t("sidebar.addToProject")} onClick={() => setPicker(true)} />
              {conv.project_id && (
                <MenuItem icon={<X size={12} />} label={t("sidebar.removeFromProject")} onClick={() => { setMenuOpen(false); onRemoveFromProject?.(conv); }} />
              )}
              <div className="hudby-border -mx-1.5 my-1.5 border-t" />
              <MenuItem icon={<Trash2 size={12} />} label={t("sidebar.deleteChat")} danger onClick={() => { setMenuOpen(false); onDelete?.(conv); }} />
            </>
          ) : (
            <ProjectPicker
              conv={conv}
              projects={projects}
              onPick={(n) => { setMenuOpen(false); onAddToProject?.(conv, n); }}
              onBack={() => setPicker(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      className={`flex min-h-8 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] transition-colors hover:bg-[rgba(74,56,117,0.25)] focus-visible:bg-[rgba(74,56,117,0.25)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[rgba(139,92,246,0.45)] ${
        danger ? "text-[rgb(var(--hudby-danger-rgb))]" : "hudby-text"
      }`}
    >
      {icon} {label}
    </button>
  );
}

function ProjectPicker({ conv, projects, onPick, onBack }) {
  const t = useT();
  const [val, setVal] = useState("");
  const existing = projects.filter((p) => p.id !== conv.project_id);
  const submit = () => { if (val.trim()) onPick(val.trim()); };
  return (
    <div>
      <div className="hudby-muted flex items-center gap-1 px-1 pb-1 text-[11px]">
        <button onClick={onBack} className="hover:hudby-text">{t("sidebar.back")}</button>
      </div>
      <div className="flex items-center gap-1 px-1 pb-1">
        <input
          autoFocus value={val} onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder={t("sidebar.projectName")}
          className="hudby-text hudby-surface-3 hudby-border w-full rounded border bg-transparent px-1.5 py-1 text-[12px] focus:outline-none"
        />
        <button onClick={submit} className="hudby-text hudby-border hudby-surface-3 rounded border px-1.5 py-1 text-[11px]">{t("sidebar.add")}</button>
      </div>
      {existing.length > 0 && (
        <div className="hudby-scroll mt-0.5 max-h-32 overflow-y-auto">
          {existing.map((p) => (
            <button
              key={p.id}
              onClick={() => onPick(p.name)}
              className="hudby-text hover:bg-[rgba(74,56,117,0.25)] focus-visible:bg-[rgba(74,56,117,0.25)] flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12.5px]"
            >
              <Folder size={12} className="hudby-muted" /> {p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}