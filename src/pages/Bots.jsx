import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, Bot as BotIcon } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotCard from "@/components/bots/BotCard";

export default function Bots() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("discover");
  const [search, setSearch] = useState("");
  const [discoverBots, setDiscoverBots] = useState([]);
  const [myBots, setMyBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [myLoading, setMyLoading] = useState(true);
  const [voting, setVoting] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const loadDiscover = useCallback(async (searchTerm) => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("botDirectory", { action: "discover", search: searchTerm });
      setDiscoverBots(res.data?.bots || []);
    } catch { setDiscoverBots([]); }
    finally { setLoading(false); }
  }, []);

  const loadMyBots = useCallback(async () => {
    setMyLoading(true);
    try {
      const page = await base44.entities.Bot.filter({}, { sort: "-created_date", limit: 100 });
      setMyBots(page.items || []);
    } catch { setMyBots([]); }
    finally { setMyLoading(false); }
  }, []);

  useEffect(() => { loadDiscover(""); loadMyBots(); }, [loadDiscover, loadMyBots]);

  useEffect(() => {
    if (tab !== "discover") return;
    const t = setTimeout(() => loadDiscover(search), 300);
    return () => clearTimeout(t);
  }, [search, tab, loadDiscover]);

  const handleVote = async (bot, vote) => {
    setVoting(bot.id);
    try {
      const res = await base44.functions.invoke("botVote", { bot_id: bot.id, vote });
      const data = res.data;
      const upd = (b) => b.id === bot.id ? { ...b, upvotes: data.upvotes, downvotes: data.downvotes, my_vote: data.my_vote } : b;
      setDiscoverBots(prev => prev.map(upd));
      setMyBots(prev => prev.map(upd));
    } catch {} finally { setVoting(null); }
  };

  const openBot = (bot) => navigate(`/chat?bot=${bot.id}`);
  const editBot = (bot) => navigate(`/bots/${bot.id}/edit`);

  const deleteBot = async () => {
    if (!confirmDelete) return;
    try {
      await base44.functions.invoke("botDirectory", { action: "delete", bot_id: confirmDelete.id });
      setMyBots(prev => prev.filter(b => b.id !== confirmDelete.id));
      setDiscoverBots(prev => prev.filter(b => b.id !== confirmDelete.id));
    } catch {} finally { setConfirmDelete(null); }
  };

  const myBotsFiltered = search
    ? myBots.filter(b => b.name.toLowerCase().includes(search.toLowerCase()) || (b.description || "").toLowerCase().includes(search.toLowerCase()))
    : myBots;

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="hudby-border flex flex-wrap items-center gap-3 border-b px-5 py-4">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="hudby-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bots"
            className="hudby-text hudby-border hudby-surface-2 w-full rounded-lg border py-2.5 pl-10 pr-3 text-[13.5px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
          />
        </div>
        <div className="hudby-border hudby-surface-2 flex rounded-lg border p-0.5">
          {["discover", "your"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md px-4 py-2 text-[13px] font-medium transition-colors ${tab === t ? "text-white" : "hudby-muted hover:hudby-text"}`}
              style={tab === t ? { background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" } : {}}
            >
              {t === "discover" ? "Discover" : "Your bots"}
            </button>
          ))}
        </div>
        <button
          onClick={() => navigate("/bots/new")}
          className="flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-[13px] font-semibold text-white transition-all"
          style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
        >
          <Plus size={15} /> Create bot
        </button>
      </div>

      {/* Content */}
      <div className="hudby-scroll flex-1 overflow-y-auto px-5 py-5">
        <AnimatePresence mode="wait">
          {tab === "discover" ? (
            <motion.div key="discover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {loading ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {[0,1,2,3].map(i => <div key={i} className="h-32 animate-pulse rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.06)" }} />)}
                </div>
              ) : discoverBots.length === 0 ? (
                <EmptyState search={search} />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {discoverBots.map(bot => (
                    <BotCard key={bot.id} bot={bot} onOpen={openBot} onVote={handleVote} voting={voting} isOwner={bot.is_owner} />
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key="your" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {myLoading ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {[0,1].map(i => <div key={i} className="h-32 animate-pulse rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.06)" }} />)}
                </div>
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
              className="hudby-surface hudby-border w-full max-w-sm rounded-2xl border p-5"
            >
              <h3 className="hudby-text-bright text-[15px] font-semibold">Delete "{confirmDelete.name}"?</h3>
              <p className="hudby-muted mt-1.5 text-[13px]">This will permanently delete the bot and all its votes. This cannot be undone.</p>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setConfirmDelete(null)} className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium">Cancel</button>
                <button onClick={deleteBot} className="rounded-lg px-3 py-2 text-[13px] font-semibold text-white" style={{ background: "rgb(var(--hudby-danger-rgb))" }}>Delete</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState({ search, isOwner }) {
  if (isOwner && !search) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <BotIcon size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <h3 className="hudby-text-bright mt-4 text-[16px] font-semibold">Create your first bot</h3>
        <p className="hudby-muted mt-1.5 max-w-xs text-[13px]">Build a custom AI assistant with custom instructions, knowledge, and personality.</p>
      </div>
    );
  }
  if (search) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Search size={28} className="hudby-muted" />
        <p className="hudby-muted mt-3 text-[14px]">No bots found for "{search}"</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
        <BotIcon size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
      </div>
      <h3 className="hudby-text-bright mt-4 text-[16px] font-semibold">No public bots yet</h3>
      <p className="hudby-muted mt-1.5 max-w-xs text-[13px]">Be the first to share a bot with the community.</p>
    </div>
  );
}