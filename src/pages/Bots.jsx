import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, Bot as BotIcon, Flame, Clock, CalendarDays, Heart } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import BotCard from "@/components/bots/BotCard";
import { useT } from "@/lib/i18n";
import "./Bots.css";
import "./AccountHub.css";

export default function Bots() {
  const t = useT();
  const navigate = useNavigate();
  const [tab, setTab] = useState("discover");
  const [period, setPeriod] = useState("all");
  const [search, setSearch] = useState("");
  const [discoverBots, setDiscoverBots] = useState([]);
  const [myBots, setMyBots] = useState([]);
  const [likedBots, setLikedBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [myLoading, setMyLoading] = useState(true);
  const [likedLoading, setLikedLoading] = useState(true);
  const [voting, setVoting] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const [myHasMore, setMyHasMore] = useState(false);
  const [likedHasMore, setLikedHasMore] = useState(false);
  const [discoverCursor, setDiscoverCursor] = useState(null);
  const [myCursor, setMyCursor] = useState(null);
  const [likedCursor, setLikedCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const initialSearchEffect = useRef(true);
  const requestIds = useRef({ discover: 0, my: 0, liked: 0 });
  const loadingMoreRef = useRef(false);

  const appendUnique = (current, incoming) => {
    const seen = new Set(current.map((bot) => bot.id));
    return [...current, ...incoming.filter((bot) => !seen.has(bot.id))];
  };

  const loadDiscover = useCallback(async (searchTerm, per, cursor = null, append = false) => {
    if (append && loadingMoreRef.current) return;
    if (append) { loadingMoreRef.current = true; setLoadingMore(true); }
    else setLoading(true);
    const requestId = ++requestIds.current.discover;
    try {
      const res = await base44.functions.invoke("botDirectory", { action: "discover", search: searchTerm, period: per, limit: 24, ...(cursor ? { cursor } : {}) });
      if (requestId !== requestIds.current.discover) return;
      const data = res.data || {};
      setDiscoverBots((current) => append ? appendUnique(current, data.bots || []) : (data.bots || []));
      setDiscoverCursor(data.next_cursor || null); setDiscoverHasMore(Boolean(data.has_more));
    } catch {
      if (requestId === requestIds.current.discover && !append) setDiscoverBots([]);
      if (requestId === requestIds.current.discover && !append) setDiscoverHasMore(false);
    } finally {
      if (requestId === requestIds.current.discover) setLoading(false);
      if (append) { loadingMoreRef.current = false; setLoadingMore(false); }
    }
  }, []);

  const loadMyBots = useCallback(async (searchTerm = "", cursor = null, append = false) => {
    if (append && loadingMoreRef.current) return;
    if (append) { loadingMoreRef.current = true; setLoadingMore(true); }
    else setMyLoading(true);
    const requestId = ++requestIds.current.my;
    try {
      const res = await base44.functions.invoke("botDirectory", { action: "my", search: searchTerm, limit: 24, ...(cursor ? { cursor } : {}) });
      if (requestId !== requestIds.current.my) return;
      const data = res.data || {};
      setMyBots((current) => append ? appendUnique(current, data.bots || []) : (data.bots || []));
      setMyCursor(data.next_cursor || null); setMyHasMore(Boolean(data.has_more));
    } catch {
      if (requestId === requestIds.current.my && !append) setMyBots([]);
      if (requestId === requestIds.current.my && !append) setMyHasMore(false);
    } finally {
      if (requestId === requestIds.current.my) setMyLoading(false);
      if (append) { loadingMoreRef.current = false; setLoadingMore(false); }
    }
  }, []);

  const loadLiked = useCallback(async (searchTerm = "", cursor = null, append = false) => {
    if (append && loadingMoreRef.current) return;
    if (append) { loadingMoreRef.current = true; setLoadingMore(true); }
    else setLikedLoading(true);
    const requestId = ++requestIds.current.liked;
    try {
      const res = await base44.functions.invoke("botDirectory", { action: "liked", search: searchTerm, limit: 24, ...(cursor ? { cursor } : {}) });
      if (requestId !== requestIds.current.liked) return;
      const data = res.data || {};
      setLikedBots((current) => append ? appendUnique(current, data.bots || []) : (data.bots || []));
      setLikedCursor(data.next_cursor || null); setLikedHasMore(Boolean(data.has_more));
    } catch {
      if (requestId === requestIds.current.liked && !append) setLikedBots([]);
      if (requestId === requestIds.current.liked && !append) setLikedHasMore(false);
    } finally {
      if (requestId === requestIds.current.liked) setLikedLoading(false);
      if (append) { loadingMoreRef.current = false; setLoadingMore(false); }
    }
  }, []);

  // Load the visible directory first. The private and liked tabs fetch on demand
  // when selected, avoiding three competing requests on every initial visit.
  useEffect(() => { loadDiscover("", "all"); }, [loadDiscover]);

  useEffect(() => {
    if (initialSearchEffect.current) { initialSearchEffect.current = false; return; }
    const timer = setTimeout(() => {
      if (tab === "discover") loadDiscover(search, period);
      else if (tab === "your") loadMyBots(search);
      else loadLiked(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, period, tab, loadDiscover, loadMyBots, loadLiked]);
  const handleVote = async (bot, vote) => {
    if (voting === bot.id) return;
    const previous = { ...bot };
    const nextVote = bot.my_vote === vote ? null : vote;
    const optimistic = {
      ...bot,
      upvotes: Math.max(0, Number(bot.upvotes || 0) + (nextVote === "up" ? 1 : 0) - (bot.my_vote === "up" ? 1 : 0)),
      downvotes: Math.max(0, Number(bot.downvotes || 0) + (nextVote === "down" ? 1 : 0) - (bot.my_vote === "down" ? 1 : 0)),
      my_vote: nextVote,
    };
    const updateBot = (current) => current.id === bot.id ? { ...current, ...optimistic } : current;
    setDiscoverBots((current) => current.map(updateBot));
    setMyBots((current) => current.map(updateBot));
    setLikedBots((current) => nextVote === "up"
      ? (current.some((item) => item.id === bot.id) ? current.map(updateBot) : [optimistic, ...current])
      : current.filter((item) => item.id !== bot.id));
    setVoting(bot.id);
    try {
      const res = await base44.functions.invoke("botVote", { bot_id: bot.id, vote });
      const data = res.data;
      const confirmed = { ...optimistic, upvotes: data.upvotes, downvotes: data.downvotes, my_vote: data.my_vote };
      const applyConfirmed = (current) => current.id === bot.id ? { ...current, ...confirmed } : current;
      setDiscoverBots((current) => current.map(applyConfirmed));
      setMyBots((current) => current.map(applyConfirmed));
      setLikedBots((current) => data.my_vote === "up"
        ? (current.some((item) => item.id === bot.id) ? current.map(applyConfirmed) : [confirmed, ...current])
        : current.filter((item) => item.id !== bot.id));
    } catch (error) {
      const restore = (current) => current.id === bot.id ? { ...current, ...previous } : current;
      setDiscoverBots((current) => current.map(restore));
      setMyBots((current) => current.map(restore));
      setLikedBots((current) => previous.my_vote === "up"
        ? (current.some((item) => item.id === bot.id) ? current.map(restore) : [previous, ...current])
        : current.filter((item) => item.id !== bot.id));
      toastVoteError(error);
    } finally {
      setVoting(null);
    }
  };

  const openBot = (bot) => navigate(`/chat?bot=${bot.id}`);
  const toastVoteError = (error) => toast.error(error?.message || "Could not save your vote. Please try again.");
  const editBot = (bot) => navigate(`/bots/${bot.id}/edit`);

  const deleteBot = async () => {
    if (!confirmDelete) return;
    try {
      await base44.functions.invoke("botDirectory", { action: "delete", bot_id: confirmDelete.id });
      setMyBots(prev => prev.filter(b => b.id !== confirmDelete.id));
      setDiscoverBots(prev => prev.filter(b => b.id !== confirmDelete.id));
      setLikedBots(prev => prev.filter(b => b.id !== confirmDelete.id));
    } catch {} finally { setConfirmDelete(null); }
  };

  const myBotsFiltered = myBots;
  const likedBotsFiltered = likedBots;

  const tabs = [
    { key: "discover", label: t("bots.discover") },
    { key: "your", label: t("bots.yourBots") },
    { key: "liked", label: t("bots.liked") },
  ];

  const periods = [
    { key: "all", label: t("bots.allTime"), icon: Flame },
    { key: "week", label: t("bots.thisWeek"), icon: CalendarDays },
    { key: "today", label: t("bots.today"), icon: Clock },
  ];

  return (
    <div className="bots-page flex h-full flex-col">
      {/* Top bar */}
      <div className="bots-page__toolbar hudby-border flex flex-wrap items-center gap-3 border-b px-5 py-4">
        <div className="relative w-full sm:w-56 sm:flex-none">
          <Search size={15} className="hudby-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("bots.search")}
            className="hudby-text hudby-border hudby-surface-2 w-full rounded-lg border py-2 pl-9 pr-3 text-[13px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
          />
        </div>
        <div className="hudby-switcher">
          {tabs.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`hudby-switcher-item relative px-4 py-2 ${active ? "is-active" : ""}`}
              >
                {active && <motion.span layoutId="bots-tab-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                <span className="relative flex items-center gap-1.5">
                  {t.key === "liked" && <Heart size={12} fill={active ? "currentColor" : "none"} />}
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
        {tab === "discover" && (
          <div className="hudby-switcher">
            {periods.map((p) => {
              const active = period === p.key;
              const Icon = p.icon;
              return (
                <button
                  key={p.key}
                  onClick={() => setPeriod(p.key)}
                  className={`hudby-switcher-item relative px-3 py-2 ${active ? "is-active" : ""}`}
                >
                  {active && <motion.span layoutId="bots-period-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                  <span className="relative flex items-center gap-1.5">
                    <Icon size={12} />
                    {p.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <button onClick={() => navigate("/bots/new")} className="hudby-glass-btn group ml-auto px-4 py-2 text-[13px]">
          <Plus size={15} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" /> {t("bots.createBot")}
        </button>
      </div>

      {/* Content */}
      <div className="bots-page__content hudby-scroll flex-1 overflow-y-auto px-5 py-5">
        <AnimatePresence mode="wait">
          {tab === "discover" ? (
            <motion.div key="discover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {loading ? (
                <SkeletonGrid n={4} />
              ) : discoverBots.length === 0 ? (
                <EmptyState search={search} />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {discoverBots.map(bot => (
                    <BotCard key={bot.id} bot={bot} onOpen={openBot} onVote={handleVote} voting={voting} isOwner={bot.is_owner} onEdit={editBot} />
                  ))}
                </div>
              )}
              {discoverHasMore && <LoadMoreButton loading={loadingMore} onClick={() => loadDiscover(search, period, discoverCursor, true)} />}
            </motion.div>
          ) : tab === "your" ? (
            <motion.div key="your" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {myLoading ? (
                <SkeletonGrid n={2} />
              ) : myBotsFiltered.length === 0 ? (
                <EmptyState search={search} isOwner />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {myBotsFiltered.map(bot => (
                    <BotCard
                      key={bot.id}
                      bot={bot}
                      onOpen={openBot}
                      onVote={handleVote}
                      voting={voting}
                      showOwner
                      onEdit={editBot}
                      onDelete={setConfirmDelete}
                      isOwner
                    />
                  ))}
                </div>
              )}
              {myHasMore && <LoadMoreButton loading={loadingMore} onClick={() => loadMyBots(search, myCursor, true)} />}
            </motion.div>
          ) : (
            <motion.div key="liked" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {likedLoading ? (
                <SkeletonGrid n={4} />
              ) : likedBotsFiltered.length === 0 ? (
                <EmptyState search={search} isLiked />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {likedBotsFiltered.map(bot => (
                    <BotCard key={bot.id} bot={bot} onOpen={openBot} onVote={handleVote} voting={voting} isOwner={bot.is_owner} onEdit={editBot} />
                  ))}
                </div>
              )}
              {likedHasMore && <LoadMoreButton loading={loadingMore} onClick={() => loadLiked(search, likedCursor, true)} />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Delete confirmation */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setConfirmDelete(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bots-page__confirm-dialog hudby-surface hudby-border w-full max-w-sm rounded-2xl border p-5"
            >
              <h3 className="hudby-text-bright text-[15px] font-semibold">{t("bots.deleteTitle")} "{confirmDelete.name}"?</h3>
              <p className="hudby-muted mt-1.5 text-[13px]">{t("bots.deleteConfirm")}</p>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setConfirmDelete(null)} className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium">{t("bots.cancel")}</button>
                <button onClick={deleteBot} className="rounded-lg px-3 py-2 text-[13px] font-semibold text-white" style={{ background: "rgb(var(--hudby-danger-rgb))" }}>{t("bots.delete")}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LoadMoreButton({ loading, onClick }) {
  return (
    <div className="flex justify-center py-6">
      <button onClick={onClick} disabled={loading} className="hudby-glass-btn px-5 py-2 text-[13px] disabled:opacity-50">
        {loading ? "Loading…" : "Load more"}
      </button>
    </div>
  );
}

function SkeletonGrid({ n }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="h-32 animate-pulse rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.06)" }} />
      ))}
    </div>
  );
}

function EmptyState({ search, isOwner, isLiked }) {
  const t = useT();
  if (isOwner && !search) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <BotIcon size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <h3 className="hudby-text-bright mt-4 text-[16px] font-semibold">{t("bots.createFirst")}</h3>
        <p className="hudby-muted mt-1.5 max-w-xs text-[13px]">{t("bots.createFirstDesc")}</p>
      </div>
    );
  }
  if (isLiked && !search) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Heart size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <h3 className="hudby-text-bright mt-4 text-[16px] font-semibold">{t("bots.noLiked")}</h3>
        <p className="hudby-muted mt-1.5 max-w-xs text-[13px]">{t("bots.noLikedDesc")}</p>
      </div>
    );
  }
  if (search) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Search size={28} className="hudby-muted" />
        <p className="hudby-muted mt-3 text-[14px]">{t("bots.noResults")} "{search}"</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
        <BotIcon size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
      </div>
      <h3 className="hudby-text-bright mt-4 text-[16px] font-semibold">{t("bots.noPublic")}</h3>
      <p className="hudby-muted mt-1.5 max-w-xs text-[13px]">{t("bots.noPublicDesc")}</p>
    </div>
  );
}