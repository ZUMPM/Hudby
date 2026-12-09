import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, Check, Zap, ArrowRight, Wrench } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import BotAvatar from "@/components/bots/BotAvatar";
import { base44 } from "@/api/base44Client";
import AmbientLight from "@/components/hudby/AmbientLight";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import ChatComposer, { providerLogo } from "@/components/hudby/ChatComposer";
import ChatMessage, { ThinkingIndicator } from "@/components/hudby/ChatMessage";
import ChatSidebar from "@/components/hudby/ChatSidebar";
import "./Chat.css";
import SuggestionCards from "@/components/hudby/SuggestionCards";
import TechText from "@/components/reactbits/TechText";
import ToolApprovalCard from "@/components/connectors/ToolApprovalCard";
import ErrorGuideCard from "@/components/hudby/ErrorGuideCard";
import { supabase } from "@/lib/supabaseClient";
import { getLanguage, subscribeLanguage, loadLanguage } from "@/lib/languageStore";
import { useT } from "@/lib/i18n";
import { buildAttachmentContext } from "@/lib/chatAttachmentContext";
import { readHudbyChatStream } from "@/lib/openRouterStream";

const RETIRED_CHAT_MODEL_IDS = new Set(["hudby-flash", "hudby-pro", "deepseek-flash", "deepseek-v4-pro"]);

function persistableMessages(messages = []) {
  return messages.map((message) => message.attachments ? {
    ...message,
    attachments: message.attachments.map(({ preview_url, ...attachment }) => attachment),
  } : message);
}

async function invokeChatStream(body, onDelta, onStatus, signal) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const session = sessionData?.session;
  if (!session?.access_token) throw new Error("Your session expired. Please sign in again.");

  const response = await fetch(
    import.meta.env.VITE_SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/deepseekChat",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: "Bearer " + session.access_token,
      },
      body: JSON.stringify({ ...body, stream: true }),
      signal,
    },
  );

  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = /** @type {Error & { response?: { status: number, data: any } }} */ (new Error(data.error || data.message || "The chat request failed."));
    error.response = { status: response.status, data };
    throw error;
  }

  // Older deployed functions return JSON; do not replay a request after acceptance.
  if (!contentType.includes("text/event-stream")) return { data: await response.json() };
  return { data: await readHudbyChatStream(response, onDelta, onStatus) };
}
async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read attachment.'));
    reader.readAsDataURL(blob);
  });
}

async function buildApiMessages(messages = [], latestAttachments = []) {
  const apiMessages = messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.tool_call_id, content: m.text };
    if (m.tool_calls && m.tool_calls.length > 0) return {
      role: 'assistant', content: m.text || null,
      tool_calls: m.tool_calls.map((tc) => ({ id: tc.id, type: 'function', function: { name: tc.name, arguments: JSON.stringify(tc.arguments) } })),
    };
    return { role: m.role, content: m.text };
  });
  if (!latestAttachments.length) return apiMessages;
  const latestUserIndex = apiMessages.map((message) => message.role).lastIndexOf('user');
  if (latestUserIndex < 0) return apiMessages;
  const parts = [{ type: 'text', text: String(apiMessages[latestUserIndex].content || 'Please review the attached file(s).') }];
  for (const attachment of latestAttachments) {
    if (attachment.type?.startsWith('image/') && attachment.preview_url) {
      parts.push({ type: 'image_url', image_url: { url: attachment.preview_url } });
    } else if (attachment.type === 'application/pdf' && attachment.preview_url) {
      try {
        if (Number(attachment.size || 0) > 2 * 1024 * 1024) throw new Error('PDF attachments must be 2 MB or smaller for direct AI document processing.');
        const response = await fetch(attachment.preview_url);
        if (!response.ok) throw new Error('Could not retrieve the attached PDF.');
        const fileData = await blobToDataUrl(await response.blob());
        parts.push({ type: 'file', file: { filename: attachment.name || 'document.pdf', file_data: fileData } });
      } catch (error) {
        throw new Error(`Could not prepare ${attachment.name || 'the PDF'} for AI review: ${error?.message || 'download failed'}`);
      }
    }
  }
  if (parts.length > 1) apiMessages[latestUserIndex].content = parts;
  return apiMessages;
}

export default function Chat() {
  const [input, setInput] = useState("");
  const [quoteText, setQuoteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [streamingStatus, setStreamingStatus] = useState("Preparing your response");
  const [streamingModelImage, setStreamingModelImage] = useState("");
  const thinkingStartedAtRef = useRef(0);
  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [conversationLimit, setConversationLimit] = useState(50);
  const [loadingMoreConversations, setLoadingMoreConversations] = useState(false);
  const [hasMoreConversations, setHasMoreConversations] = useState(false);
  const [messageWindowSize, setMessageWindowSize] = useState(50);
  const preserveMessageScrollRef = useRef(null);
  const [activeId, setActiveId] = useState(null);
  const [activeMessages, setActiveMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [modelId, setModelId] = useState("openrouter/auto");
  const [costTier, setCostTier] = useState("low");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [modelOptions, setModelOptions] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [pendingApproval, setPendingApproval] = useState(null);
  const [botContext, setBotContext] = useState(null);
  const [activeConnectors, setActiveConnectors] = useState(new Set());
  const [referenceUrls, setReferenceUrls] = useState([]);
  const [sourceContext, setSourceContext] = useState("");
  const [sourceSelection, setSourceSelection] = useState({});
  const [selectedSources, setSelectedSources] = useState([]);
  const [sourceSettingsReady, setSourceSettingsReady] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [webToolsEnabled, setWebToolsEnabled] = useState(false);
  const [imageGenerationEnabled, setImageGenerationEnabled] = useState(false);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [chatDragging, setChatDragging] = useState(false);
  const [language, setLanguage] = useState(getLanguage());
  const t = useT();
  const location = useLocation();
  const botParam = new URLSearchParams(location.search).get("bot");
  const scrollRef = useRef(null);
  const stopRef = useRef(false);
  const activeRequestControllerRef = useRef(null);
  const activeRequestTokenRef = useRef(null);
  const streamingBufferRef = useRef("");
  const streamingFrameRef = useRef(0);

  const flushStreaming = useCallback(() => {
    if (streamingFrameRef.current) cancelAnimationFrame(streamingFrameRef.current);
    streamingFrameRef.current = 0;
    const chunk = streamingBufferRef.current;
    streamingBufferRef.current = "";
    if (chunk) setStreaming((previous) => previous + chunk);
  }, []);

  const queueStreamingDelta = useCallback((delta) => {
    if (typeof delta !== "string" || !delta) return;
    streamingBufferRef.current += delta;
    if (streamingFrameRef.current) return;
    streamingFrameRef.current = requestAnimationFrame(() => {
      streamingFrameRef.current = 0;
      const chunk = streamingBufferRef.current;
      streamingBufferRef.current = "";
      if (chunk) setStreaming((previous) => previous + chunk);
    });
  }, []);

  const clearStreamingBuffer = useCallback(() => {
    if (streamingFrameRef.current) cancelAnimationFrame(streamingFrameRef.current);
    streamingFrameRef.current = 0;
    streamingBufferRef.current = "";
    setStreaming("");
  }, []);

  useEffect(() => () => {
    activeRequestControllerRef.current?.abort();
    if (streamingFrameRef.current) cancelAnimationFrame(streamingFrameRef.current);
  }, []);

  const selectedModel = modelOptions.find((model) => model.id === modelId) || modelOptions[0];
  const isHudbyModel = String(selectedModel?.id || "").startsWith("hudby-") || String(selectedModel?.provider || "").toLowerCase() === "hudby";
  const modelImage = isHudbyModel ? "https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" : providerLogo(selectedModel?.provider || String(selectedModel?.id || "").split("/")[0]);
  const hasChat = activeMessages.length > 0 || streaming;
  const messageStartIndex = Math.max(0, activeMessages.length - messageWindowSize);
  const visibleMessages = activeMessages.slice(messageStartIndex);

  const loadConversations = useCallback(async () => {
    if (conversationLimit === 50) setLoadingList(true);
    else setLoadingMoreConversations(true);
    try {
      const page = await base44.entities.Conversation.filter(
        { status: { $ne: "deleted" } },
        { sort: "-updated_date", limit: conversationLimit + 1, fields: ["title", "preview", "pinned", "project_id", "project_name", "created_date", "updated_date"] }
      );
      const fetched = page.items || [];
      setHasMoreConversations(fetched.length > conversationLimit);
      let items = fetched.slice(0, conversationLimit);
      if (search) items = items.filter((c) => (c.title || "").toLowerCase().includes(search.toLowerCase()));
      setConversations(items);
    } catch { setConversations([]); setHasMoreConversations(false); }
    finally { setLoadingList(false); setLoadingMoreConversations(false); }
  }, [search, conversationLimit]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const handleConversationSearch = (value) => {
    setConversationLimit(50);
    setSearch(value);
  };

  const loadMoreConversations = () => setConversationLimit((current) => current + 50);

  // Read the same Supabase profile image used by the account sidebar for chat avatars.
  useEffect(() => {
    let active = true;
    const syncAvatar = (authUser) => {
      if (!active) return;
      setProfileAvatarUrl(authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture || "");
    };
    supabase.auth.getUser().then(({ data }) => syncAvatar(data?.user)).catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((_event, session) => syncAvatar(session?.user));
    return () => { active = false; data?.subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    base44.functions.invoke("adminAction", { action: "get_ai_provider_config" })
      .then((res) => {
        if (!active) return;
        const config = res.data || {};
        const configuredModels = Array.isArray(config.models)
          ? config.models.filter((model) => !RETIRED_CHAT_MODEL_IDS.has(String(model?.id || "").toLowerCase()))
          : [];
        if (Array.isArray(config.models)) setModelOptions(configuredModels);
        const configuredDefault = RETIRED_CHAT_MODEL_IDS.has(String(config.default_model || "").toLowerCase())
          ? "openrouter/auto"
          : (config.default_model || "openrouter/auto");
        if (botContext?.model_id && !RETIRED_CHAT_MODEL_IDS.has(String(botContext.model_id).toLowerCase())) setModelId(botContext.model_id);
        else if (config.provider === "openrouter") setModelId((current) =>
          !current || current === "openrouter/auto" || RETIRED_CHAT_MODEL_IDS.has(String(current).toLowerCase())
            ? configuredDefault
            : current
        );
      })
      .catch(() => {});
    return () => { active = false; };
  }, [botContext?.model_id]);
  useEffect(() => {
    if (!activeId || !sourceSettingsReady) return;
    const timer = setTimeout(() => {
      base44.entities.Conversation.update(activeId, { source_settings: sourceSelection }).catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [activeId, sourceSettingsReady, sourceSelection]);



  useEffect(() => {
    base44.entities.Wallet.filter({}, { limit: 1 })
      .then((page) => setWallet(page.items?.[0] || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: streaming ? "auto" : "smooth" });
  }, [activeMessages, streaming, busy]);

  useEffect(() => {
    const previous = preserveMessageScrollRef.current;
    if (!previous || !scrollRef.current) return;
    scrollRef.current.scrollTop = previous.scrollTop + (scrollRef.current.scrollHeight - previous.scrollHeight);
    preserveMessageScrollRef.current = null;
  }, [messageWindowSize]);

  useEffect(() => { loadLanguage(); return subscribeLanguage(setLanguage); }, []);

  useEffect(() => {
    if (!botParam) { setBotContext(null); return; }
    base44.functions.invoke("botDirectory", { action: "get", bot_id: botParam })
      .then((res) => {
        const b = res.data?.bot;
        if (b) { setBotContext({ id: b.id, name: b.name, image: b.image_url, description: b.description, model_id: b.model_id || "", model_name: b.model_name || "" }); if (b.model_id) setModelId(b.model_id); }
      })
      .catch(() => setBotContext(null));
  }, [botParam]);

  const hydrateAttachments = async (messages = []) => Promise.all(messages.map(async (message) => {
    if (!Array.isArray(message.attachments) || !message.attachments.length) return message;
    const attachments = await Promise.all(message.attachments.map(async (attachment) => {
      if (!attachment.path) return attachment;
      if (attachment.generated && attachment.expires_at && Date.parse(attachment.expires_at) <= Date.now()) {
        return { ...attachment, expired: true, preview_url: "" };
      }
      try {
        const secondsLeft = attachment.expires_at
          ? Math.max(1, Math.floor((Date.parse(attachment.expires_at) - Date.now()) / 1000))
          : 3600;
        const { data } = await supabase.storage.from("chat-attachments").createSignedUrl(attachment.path, Math.min(24 * 60 * 60, secondsLeft));
        return { ...attachment, preview_url: data?.signedUrl || "" };
      } catch { return { ...attachment, preview_url: "" }; }
    }));
    return { ...message, attachments };
  }));

  const addAttachments = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    setAttachmentUploading(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in again before attaching files.");
      const uploaded = [];
      for (const file of files) {
        if (file.size > 20 * 1024 * 1024) throw new Error(`${file.name} is larger than the 20 MB attachment limit.`);
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "attachment";
        const path = `${authData.user.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
        if (uploadError) throw uploadError;
        const { data: signed } = await supabase.storage.from("chat-attachments").createSignedUrl(path, 24 * 60 * 60);
        let textContent = "";
        if (file.type.startsWith("text/") || /\.(txt|md|markdown|csv|json|ya?ml|xml|html|log|toml)$/i.test(file.name)) {
          try { textContent = (await file.text()).slice(0, 60000); } catch {}
        }
        const { data: savedSource, error: sourceError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: file.name,
          content: textContent,
          source_type: "file",
          mime_type: file.type || "application/octet-stream",
          storage_path: path,
          enabled: true,
        }).select("id").single();
        if (sourceError) {
          await supabase.storage.from("chat-attachments").remove([path]);
          throw sourceError;
        }
        uploaded.push({ id: path, source_id: savedSource.id, name: file.name, type: file.type || "application/octet-stream", size: file.size, path, preview_url: signed?.signedUrl || "", text_content: textContent });
      }
      setPendingAttachments((current) => [...current, ...uploaded]);
    } catch (error) {
      setActiveMessages((current) => [...current, { role: "error", code: "attachment_upload", text: error?.message || "Could not upload attachment.", created_at: new Date().toISOString() }]);
    } finally { setAttachmentUploading(false); }
  };

  const removePendingAttachment = async (attachment) => {
    setPendingAttachments((current) => current.filter((item) => item.id !== attachment.id));
    if (attachment.path && !attachment.source_id) await supabase.storage.from("chat-attachments").remove([attachment.path]).catch(() => {});
  };

  const persistGeneratedImages = async (images = []) => {
    if (!Array.isArray(images) || !images.length) return [];
    const { data: authData } = await supabase.auth.getUser();
    const userId = authData?.user?.id;
    if (!userId) return [];
    const saved = [];
    for (const image of images.slice(0, 4)) {
      const url = typeof image === 'string' ? image : image?.image_url?.url || (typeof image?.image_url === 'string' ? image.image_url : '') || image?.imageUrl || image?.url || (image?.b64_json ? `data:image/png;base64,${image.b64_json}` : '');
      if (typeof url !== 'string' || !url.startsWith('data:image/')) continue;
      try {
        const response = await fetch(url);
        if (!response.ok) continue;
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) continue;
        const extension = blob.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
        const path = `${userId}/generated-images/chat/${crypto.randomUUID()}-generated.${extension}`;
        const { error } = await supabase.storage.from('chat-attachments').upload(path, blob, { contentType: blob.type, cacheControl: "86400", upsert: false });
        if (error) {
          saved.push({ id: `generated-preview-${saved.length + 1}`, name: `Generated image ${saved.length + 1}`, type: blob.type, size: blob.size, preview_url: url, generated: true, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() });
          continue;
        }
        const fileName = path.split("/").pop();
        let storedAt = Number.NaN;
        try {
          const { data: storedFiles } = await supabase.storage.from("chat-attachments").list(`${userId}/generated-images/chat`, {
            search: fileName,
            limit: 1,
          });
          storedAt = Date.parse(storedFiles?.find((item) => item.name === fileName)?.created_at || "");
        } catch {}
        const expires_at = new Date((Number.isFinite(storedAt) ? storedAt : Date.now()) + 24 * 60 * 60 * 1000).toISOString();
        const { data: signed } = await supabase.storage.from('chat-attachments').createSignedUrl(path, 24 * 60 * 60);
        saved.push({ id: path, name: `Generated image ${saved.length + 1}`, type: blob.type, size: blob.size, path, preview_url: signed?.signedUrl || url, generated: true, expires_at });
      } catch (error) { console.warn('[chat] generated image persistence failed:', error?.message || error); }
    }
    return saved;
  };

  const selectConversation = async (conv) => {
    if (activeId === conv.id) return;
    activeRequestControllerRef.current?.abort();
    activeRequestControllerRef.current = null;
    activeRequestTokenRef.current = null;
    setMessageWindowSize(50);
    pendingAttachments.forEach((attachment) => { if (attachment.path && !attachment.source_id) supabase.storage.from("chat-attachments").remove([attachment.path]).catch(() => {}); });
    setPendingAttachments([]);
    setActiveId(conv.id);
    setSourceSettingsReady(false);
    setSourceContext(""); setReferenceUrls([]);
    setBusy(false); clearStreamingBuffer(); setStreamingStatus("");
    try {
      const full = await base44.entities.Conversation.get(conv.id);
      setActiveMessages(await hydrateAttachments(full.messages || []));
      setSourceSelection(full.source_settings && typeof full.source_settings === "object" ? full.source_settings : {});
      setSelectedSources([]);
      setSourceSettingsReady(true);
      if (full.bot_id) {
        let bot = null;
        try {
          const botRes = await base44.functions.invoke("botDirectory", { action: "get", bot_id: full.bot_id });
          bot = botRes.data?.bot || null;
        } catch { /* Keep conversation history available if bot metadata cannot be loaded. */ }
        setBotContext({ id: full.bot_id, name: bot?.name || full.bot_name, image: bot?.image_url || full.bot_image, description: bot?.description || "", model_id: bot?.model_id || "", model_name: bot?.model_name || "" });
        if (bot?.model_id) setModelId(bot.model_id);
      } else {
        setBotContext(null);
      }
    } catch { setActiveMessages([]); setSourceSelection({}); setSourceSettingsReady(true); }
  };

  useEffect(() => {
    const requestedId = new URLSearchParams(location.search).get("conversation");
    if (!requestedId || loadingList || activeId === requestedId) return;
    let cancelled = false;
    const match = conversations.find((conversation) => conversation.id === requestedId);
    if (match) {
      selectConversation(match);
    } else {
      base44.entities.Conversation.get(requestedId).then((conversation) => {
        if (!cancelled && conversation?.id) selectConversation(conversation);
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [location.search, conversations, loadingList, activeId]);

  const deleteConversation = async (conv) => {
    try {
      const full = await base44.entities.Conversation.get(conv.id);
      const paths = (full.messages || []).flatMap((message) => message.attachments || []).filter((attachment) => !attachment.source_id).map((attachment) => attachment.path).filter(Boolean);
      if (paths.length) await supabase.storage.from("chat-attachments").remove(paths);
    } catch {}
    try { await base44.entities.Conversation.delete(conv.id); } catch {}
    if (activeId === conv.id) {
      activeRequestControllerRef.current?.abort();
      activeRequestControllerRef.current = null;
      activeRequestTokenRef.current = null;
      setBusy(false);
      setActiveId(null); setActiveMessages([]); setSourceSelection({}); setSelectedSources([]); setSourceContext(""); setReferenceUrls([]); setSourceSettingsReady(false);
    }
    loadConversations();
  };

  const renameConversation = async (conv, name) => {
    try { await base44.entities.Conversation.update(conv.id, { title: name }); loadConversations(); } catch {}
  };

  const togglePin = async (conv) => {
    try { await base44.entities.Conversation.update(conv.id, { pinned: !conv.pinned }); loadConversations(); } catch {}
  };

  const addToProject = async (conv, projectName) => {
    const id = projectName.trim().toLowerCase().replace(/\s+/g, "-");
    if (!id) return;
    try { await base44.entities.Conversation.update(conv.id, { project_id: id, project_name: projectName.trim() }); loadConversations(); } catch {}
  };

  const removeFromProject = async (conv) => {
    try { await base44.entities.Conversation.update(conv.id, { project_id: "", project_name: "" }); loadConversations(); } catch {}
  };

  const newChat = () => {
    activeRequestControllerRef.current?.abort();
    activeRequestControllerRef.current = null;
    activeRequestTokenRef.current = null;
    setMessageWindowSize(50);
    pendingAttachments.forEach((attachment) => { if (attachment.path) supabase.storage.from("chat-attachments").remove([attachment.path]).catch(() => {}); });
    setPendingAttachments([]);
    setActiveId(null); setActiveMessages([]); clearStreamingBuffer(); setStreamingStatus(""); setBusy(false); setInput(""); setQuoteText("");
    setSourceSelection({}); setSourceContext(""); setReferenceUrls([]); setSourceSettingsReady(false);
    setBotContext(null);
    if (botParam) window.history.replaceState({}, "", "/chat");
  };

  const stop = () => {
    stopRef.current = true;
    activeRequestControllerRef.current?.abort();
  };

  const toggleConnector = (id) => setActiveConnectors((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const selectBot = (bot) => { setBotContext({ id: bot.id, name: bot.name, image: bot.image_url || bot.image, description: bot.description || "", model_id: bot.model_id || "", model_name: bot.model_name || "" }); if (bot.model_id) setModelId(bot.model_id); };
  const clearBot = () => setBotContext(null);

  // base: the history to send from (retry passes the history before the failed message). Error cards are never sent or saved.
  const send = async (text, base = activeMessages, suppliedAttachments) => {
    const attachmentsToSend = suppliedAttachments === undefined ? pendingAttachments : suppliedAttachments;
    const typedContent = (text ?? input).trim();
    if ((!typedContent && !attachmentsToSend.length) || busy) return;
    const content = typedContent || "Please review the attached file(s).";
    const responseModelId = modelId;
    const responseModelImage = modelImage;
    setStreamingModelImage(responseModelImage);
    if (!wallet || (wallet.balance || 0) <= 0) return;
    thinkingStartedAtRef.current = performance.now();
    setInput(""); setQuoteText(""); setBusy(true); setStreamingStatus("Preparing your response"); stopRef.current = false; clearStreamingBuffer();
    const requestController = new AbortController();
    const requestToken = crypto.randomUUID();
    activeRequestControllerRef.current = requestController;
    activeRequestTokenRef.current = requestToken;

    const messageSources = [...selectedSources, ...attachmentsToSend.filter((attachment) => attachment.source_id).map((attachment) => ({ id: attachment.source_id, title: attachment.name, source_type: "file", detail: attachment.type || "Uploaded file" }))];
    const userMsg = { role: "user", text: content, attachments: attachmentsToSend, sources: messageSources, created_at: new Date().toISOString() };
    const attachmentContext = buildAttachmentContext([{ role: "user", attachments: attachmentsToSend }]);
    setPendingAttachments([]);
    const newMessages = [...base.filter((m) => m.role !== "error"), userMsg];
    setActiveMessages(newMessages);
    setStreaming("");
    const title = content.slice(0, 40) + (content.length > 40 ? "…" : "");

    let convId = activeId;
    try {
      if (!convId) {
        const created = await base44.entities.Conversation.create({
          title, messages: persistableMessages(newMessages), preview: content.slice(0, 80),
          message_count: newMessages.length, model: modelId,
          ...(botContext ? { bot_id: botContext.id, bot_name: botContext.name, bot_image: botContext.image } : {}),
          source_settings: sourceSelection,
        });
        convId = created.id;
        if (activeRequestTokenRef.current === requestToken) {
          setActiveId(convId);
          setSourceSettingsReady(true);
          loadConversations();
        }
      }

      const apiMessages = await buildApiMessages(newMessages, attachmentsToSend);
      const chatBody = { chat_surface: "chat", messages: apiMessages, model: modelId, cost_tier: costTier, active_connectors: Array.from(activeConnectors), reference_urls: referenceUrls, source_context: [sourceContext, attachmentContext].filter(Boolean).join("\n\n"), language, web_tools_enabled: webToolsEnabled, image_generation_enabled: imageGenerationEnabled, conversation_id: convId, ...(botContext ? { bot_id: botContext.id } : {}) };
      const res = await invokeChatStream(chatBody, queueStreamingDelta, (status) => setStreamingStatus(status), requestController.signal);
      flushStreaming();
      const data = res.data;
      if (data?.requires_approval) {
        const toolCallMsg = {
          role: "assistant", text: "",
          tool_calls: [{ id: data.tool_call.id, name: data.tool_call.name, arguments: data.tool_call.arguments }],
          connector_id: data.connection_id, connector_name: data.provider_name,
          approval_status: "pending", model_id: responseModelId, model_image: responseModelImage, created_at: new Date().toISOString(),
        };
        setActiveMessages((prev) => [...prev.map((m) => m.approval_status === "pending" ? { ...m, approval_status: "expired" } : m), toolCallMsg]);
        setPendingApproval({
          tool_call: data.tool_call, connection_id: data.connection_id,
          provider_name: data.provider_name, favicon_url: data.favicon_url, assistant_message: data.assistant_message,
          api_messages: [...apiMessages, data.assistant_message],
        });
        setBusy(false); return;
      }
      const reply = data?.reply || "";
      const generatedAttachments = await persistGeneratedImages(data?.images || []);
      if (data?.balance_cents !== undefined) {
        setWallet((w) => w ? { ...w, balance: data.balance_cents } : { balance: data.balance_cents });
        window.dispatchEvent(new CustomEvent("hudby-wallet-updated", { detail: { balance: Number(data.balance_cents) } }));
      }

      const finalText = stopRef.current ? "⏹ Response stopped." : reply;
      const actualModelId = data?.usage?.actual_model_id || responseModelId;
      const actualModelImage = actualModelId === responseModelId ? responseModelImage : providerLogo(String(actualModelId).split("/")[0]);
      const assistantMsg = { role: "assistant", text: finalText, thinking_status: "done", thinking_elapsed: Math.max(0, (performance.now() - thinkingStartedAtRef.current) / 1000), ...(generatedAttachments.length ? { attachments: generatedAttachments } : {}), ...(Array.isArray(data?.tool_suggestions) && data.tool_suggestions.length ? { tool_suggestions: data.tool_suggestions } : {}), ...(Array.isArray(data?.sources) && data.sources.length ? { sources: data.sources } : {}), ...(Array.isArray(data?.structured_ui) && data.structured_ui.length ? { structured_blocks: data.structured_ui } : {}), model_id: actualModelId, model_image: actualModelImage, requested_model_id: responseModelId, created_at: new Date().toISOString() };
      const allMessages = [...newMessages, assistantMsg];
      setActiveMessages(allMessages);
      clearStreamingBuffer();

      try {
        if (convId) {
          await base44.entities.Conversation.update(convId, { messages: persistableMessages(allMessages), preview: finalText.slice(0, 80), message_count: allMessages.length, source_settings: sourceSelection });
        } else {
          const created = await base44.entities.Conversation.create({ title, messages: persistableMessages(allMessages), preview: finalText.slice(0, 80), message_count: allMessages.length, model: modelId, source_settings: sourceSelection });
          setActiveId(created.id);
          setSourceSettingsReady(true);
        }
        loadConversations();
      } catch { /* persistence failed — chat visible in session */ }
    } catch (err) {
      clearStreamingBuffer();
      const isInsufficient = err?.response?.status === 402 || err?.response?.data?.error === "insufficient_credits";
      if (isInsufficient) window.dispatchEvent(new CustomEvent("hudby-wallet-updated", { detail: { balance: Number(err?.response?.data?.balance_cents ?? 0) } }));
      const code = isInsufficient ? "insufficient_credits" : err?.response ? "ai_unavailable" : "network";
      const msg = err?.response?.data?.message || err?.response?.data?.error || err?.message || "";
      if (activeRequestTokenRef.current === requestToken) {
        if (requestController.signal.aborted) {
          const stoppedMessage = { role: "assistant", text: "Response stopped.", model_id: responseModelId, model_image: responseModelImage, created_at: new Date().toISOString() };
          const stoppedMessages = [...newMessages, stoppedMessage];
          setActiveMessages(stoppedMessages);
          if (convId) {
            base44.entities.Conversation.update(convId, { messages: persistableMessages(stoppedMessages), preview: "Response stopped.", message_count: stoppedMessages.length }).catch(() => {});
          }
        } else {
          setActiveMessages((prev) => [...prev, { role: "error", code, text: msg, model_image: responseModelImage, thinking_status: "error", thinking_elapsed: Math.max(0, (performance.now() - thinkingStartedAtRef.current) / 1000), created_at: new Date().toISOString() }]);
        }
      }
    } finally {
      if (activeRequestTokenRef.current === requestToken) {
        activeRequestControllerRef.current = null;
        activeRequestTokenRef.current = null;
        setBusy(false);
        setStreamingStatus("");
      }
    }
  };

  const continueConversation = async (apiMessages, currentMessages) => {
    const requestController = new AbortController();
    const requestToken = crypto.randomUUID();
    thinkingStartedAtRef.current = performance.now();
    activeRequestControllerRef.current = requestController;
    activeRequestTokenRef.current = requestToken;
    try {
      const attachmentContext = buildAttachmentContext(currentMessages);
      const chatBody = { chat_surface: "chat", messages: apiMessages, model: modelId, cost_tier: costTier, active_connectors: Array.from(activeConnectors), reference_urls: referenceUrls, source_context: [sourceContext, attachmentContext].filter(Boolean).join("\n\n"), language, web_tools_enabled: webToolsEnabled, image_generation_enabled: imageGenerationEnabled, ...(activeId ? { conversation_id: activeId } : {}), ...(botContext ? { bot_id: botContext.id } : {}) };
      const res = await invokeChatStream(chatBody, queueStreamingDelta, (status) => setStreamingStatus(status), requestController.signal);
      flushStreaming();
      const data = res.data;
      if (data?.requires_approval) {
        const toolCallMsg = {
          role: "assistant", text: "",
          tool_calls: [{ id: data.tool_call.id, name: data.tool_call.name, arguments: data.tool_call.arguments }],
          connector_id: data.connection_id, connector_name: data.provider_name,
          approval_status: "pending", model_id: [...currentMessages].reverse().find((message) => message.model_id)?.model_id || modelId, model_image: [...currentMessages].reverse().find((message) => message.model_image)?.model_image || modelImage, created_at: new Date().toISOString(),
        };
        setActiveMessages((prev) => [...prev.map((m) => m.approval_status === "pending" ? { ...m, approval_status: "expired" } : m), toolCallMsg]);
        setPendingApproval({
          tool_call: data.tool_call, connection_id: data.connection_id,
          provider_name: data.provider_name, favicon_url: data.favicon_url, assistant_message: data.assistant_message,
          api_messages: [...apiMessages, data.assistant_message],
        });
        return;
      }
      if (data?.balance_cents !== undefined) {
        setWallet((w) => w ? { ...w, balance: data.balance_cents } : { balance: data.balance_cents });
        window.dispatchEvent(new CustomEvent("hudby-wallet-updated", { detail: { balance: Number(data.balance_cents) } }));
      }
      const reply = data?.reply || "";
      const generatedAttachments = await persistGeneratedImages(data?.images || []);
      const finalText = stopRef.current ? "⏹ Response stopped." : reply;
      const priorModel = [...currentMessages].reverse().find((message) => message.model_id || message.model_image);
      const actualModelId = data?.usage?.actual_model_id || priorModel?.model_id || modelId;
      const actualModelImage = actualModelId === (priorModel?.model_id || modelId)
        ? (priorModel?.model_image || modelImage)
        : providerLogo(String(actualModelId).split("/")[0]);
      const assistantMsg = { role: "assistant", text: finalText, thinking_status: "done", thinking_elapsed: Math.max(0, (performance.now() - thinkingStartedAtRef.current) / 1000), ...(generatedAttachments.length ? { attachments: generatedAttachments } : {}), ...(Array.isArray(data?.tool_suggestions) && data.tool_suggestions.length ? { tool_suggestions: data.tool_suggestions } : {}), ...(Array.isArray(data?.sources) && data.sources.length ? { sources: data.sources } : {}), ...(Array.isArray(data?.structured_ui) && data.structured_ui.length ? { structured_blocks: data.structured_ui } : {}), model_id: actualModelId, model_image: actualModelImage, requested_model_id: priorModel?.model_id || modelId, created_at: new Date().toISOString() };
      const allMessages = [...currentMessages, assistantMsg];
      setActiveMessages(allMessages);
      clearStreamingBuffer();
      try {
        if (activeId) {
          await base44.entities.Conversation.update(activeId, { messages: persistableMessages(allMessages), preview: finalText.slice(0, 80), message_count: allMessages.length, source_settings: sourceSelection });
        } else {
          const title = (currentMessages[0]?.text || "Conversation").slice(0, 40);
          const created = await base44.entities.Conversation.create({ title, messages: persistableMessages(allMessages), preview: finalText.slice(0, 80), message_count: allMessages.length, model: modelId, source_settings: sourceSelection });
          setActiveId(created.id);
          setSourceSettingsReady(true);
        }
        loadConversations();
      } catch {}
    } catch (err) {
      clearStreamingBuffer();
      if (activeRequestTokenRef.current === requestToken) {
        if (requestController.signal.aborted) {
          const priorModel = [...currentMessages].reverse().find((message) => message.model_id || message.model_image);
          const stoppedMessage = { role: "assistant", text: "Response stopped.", model_id: priorModel?.model_id || modelId, model_image: priorModel?.model_image || modelImage, created_at: new Date().toISOString() };
          const stoppedMessages = [...currentMessages, stoppedMessage];
          setActiveMessages(stoppedMessages);
          if (activeId) {
            base44.entities.Conversation.update(activeId, { messages: persistableMessages(stoppedMessages), preview: "Response stopped.", message_count: stoppedMessages.length }).catch(() => {});
          }
        } else {
          setActiveMessages((prev) => [...prev, { role: "error", code: err?.response ? "ai_unavailable" : "network", text: err?.response?.data?.error || err?.message || "", model_image: [...currentMessages].reverse().find((message) => message.model_image)?.model_image || modelImage, thinking_status: "error", thinking_elapsed: Math.max(0, (performance.now() - thinkingStartedAtRef.current) / 1000), created_at: new Date().toISOString() }]);
        }
      }
    } finally {
      if (activeRequestTokenRef.current === requestToken) {
        activeRequestControllerRef.current = null;
        activeRequestTokenRef.current = null;
        setBusy(false);
        setStreamingStatus("");
      }
    }
  };

  const retryLast = () => {
    const idx = activeMessages.map((m) => m.role).lastIndexOf("user");
    if (idx >= 0) send(activeMessages[idx].text, activeMessages.slice(0, idx), activeMessages[idx].attachments || []);
  };

  const handleApprove = async () => {
    if (!pendingApproval) return;
    const { tool_call, connection_id, provider_name, api_messages } = pendingApproval;
    setPendingApproval(null);
    setBusy(true); setStreamingStatus("Preparing your response"); stopRef.current = false;
    try {
      const execRes = await base44.functions.invoke("mcpManage", {
        action: "execute", connection_id, tool_name: tool_call.name,
        arguments: tool_call.arguments, approved: true,
      });
      const execData = execRes.data || execRes;
      const resultStr = typeof execData.result === "string" ? execData.result : JSON.stringify(execData.result);
      const toolResultMsg = {
        role: "tool", text: resultStr.slice(0, 500),
        tool_call_id: tool_call.id, tool_name: tool_call.name,
        connector_id: connection_id, connector_name: provider_name,
        approval_status: "approved", created_at: new Date().toISOString(),
      };
      const newMsgs = [...activeMessages, toolResultMsg];
      setActiveMessages(newMsgs);
      const continueMessages = [...api_messages, { role: "tool", tool_call_id: tool_call.id, content: resultStr.slice(0, 8000) }];
      await continueConversation(continueMessages, newMsgs);
    } catch (e) {
      // Show the fix-it guide, and let the AI explain the failure so the conversation keeps going.
      const errText = e?.response?.data?.error || e?.message || "The action failed";
      const errMsg = { role: "error", code: "tool_failed", text: `${provider_name}: ${errText}`, created_at: new Date().toISOString() };
      const withErr = [...activeMessages, errMsg];
      setActiveMessages(withErr);
      const continueMessages = [...api_messages, {
        role: "tool", tool_call_id: tool_call.id,
        content: `Error from ${provider_name}: ${errText}. Explain what failed and give the user clear numbered steps to fix it (for sign-in errors: open Connectors, disconnect ${provider_name}, connect it again, then retry).`,
      }];
      await continueConversation(continueMessages, withErr);
    } finally { setBusy(false); setStreamingStatus(""); }
  };

  const handleDeny = async () => {
    if (!pendingApproval) return;
    const { tool_call, api_messages } = pendingApproval;
    setPendingApproval(null);
    setActiveMessages((prev) => prev.map((m, i) => i === prev.length - 1 ? { ...m, approval_status: "denied" } : m));
    setBusy(true); setStreamingStatus("Preparing your response");
    const continueMessages = [...api_messages, { role: "tool", tool_call_id: tool_call.id, content: "The user denied this tool call. Please respond without using this tool." }];
    await continueConversation(continueMessages, activeMessages);
    setBusy(false); setStreamingStatus("");
  };

  const handleAlwaysAllow = async () => {
    if (!pendingApproval) return;
    const { connection_id } = pendingApproval;
    try {
      await base44.functions.invoke("mcpManage", {
        action: "update_permission", connection_id, permission_mode: "approve_all",
      });
    } catch { /* non-critical — approve still runs */ }
  };

  const sendRef = useRef(send);
  sendRef.current = send;
  const handleAssistantAction = useCallback((message, action) => {
    if (action?.submit) sendRef.current(message);
    else setInput(message);
  }, []);
  const handleEnableTool = useCallback((tool) => {
    if (tool === "web_search") setWebToolsEnabled(true);
    if (tool === "image_generation") setImageGenerationEnabled(true);
  }, []);
  const enabledTools = useMemo(() => ({ web_search: webToolsEnabled, image_generation: imageGenerationEnabled }), [webToolsEnabled, imageGenerationEnabled]);

  const copyMessage = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="hudby-chat-page flex h-full">
      {/* Conversation sidebar */}
      <div className="hudby-border hidden w-[260px] shrink-0 border-r md:block lg:w-[280px]">
        <ChatSidebar
          conversations={conversations}
          activeId={activeId}
          onSelect={selectConversation}
          onNew={newChat}
          onDelete={deleteConversation}
          onRename={renameConversation}
          onTogglePin={togglePin}
          onAddToProject={addToProject}
          onRemoveFromProject={removeFromProject}
          loading={loadingList}
          search={search}
          onSearch={handleConversationSearch}
          hasMore={hasMoreConversations}
          loadingMore={loadingMoreConversations}
          onLoadMore={loadMoreConversations}
        />
      </div>

      {/* Chat area */}      <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden"
        onDragEnter={(event) => { if (event.dataTransfer?.types?.includes("Files")) { event.preventDefault(); setChatDragging(true); } }}
        onDragOver={(event) => { if (event.dataTransfer?.types?.includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setChatDragging(false); }}
        onDrop={(event) => { event.preventDefault(); setChatDragging(false); if (event.dataTransfer?.files?.length) addAttachments(event.dataTransfer.files); }}>
        {chatDragging && <div className="hudby-drop-overlay pointer-events-none absolute inset-3 z-[80]"><div className="hudby-drop-message">Drop files anywhere in this chat to attach</div></div>}
        <div className={`pointer-events-none absolute inset-0 z-0 transition-opacity duration-500 ease-out ${hasChat ? "opacity-0" : "opacity-100"}`}>
          <AmbientLight intensity={busy ? 2 : input.length > 0 ? 1 : 0} />
        </div>

        {botContext && (
          <div className="hudby-border relative z-10 flex items-center gap-3 border-b px-5 py-3">
            <BotAvatar image_url={botContext.image} name={botContext.name} size={36} />
            <div className="min-w-0">
              <div className="hudby-text-bright truncate text-[14px] font-semibold">{botContext.name}</div>
              {botContext.description && <div className="hudby-muted truncate text-[11.5px]">{botContext.description}</div>}
            </div>
          </div>
        )}
        <div ref={scrollRef} className="hudby-scroll relative z-10 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            {!hasChat ? (
              <motion.div
                key="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10 }}
                className="flex min-h-full flex-col items-center justify-center px-6 pt-16 pb-10"
              >
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                >
                  <HudbyLogo size={64} animated glow />
                </motion.div>
                <motion.p
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
                  className="hudby-muted mt-6 text-[14px] font-light"
                  style={{ letterSpacing: "0.02em" }}
                >
                  {t("chat.welcome")}
                </motion.p>
                <motion.h1
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.26, duration: 0.5 }}
                  className="hudby-text-bright mt-3 flex w-full items-center justify-center text-center text-[36px] font-semibold tracking-tight"
                  aria-label={t("chat.title")}
                >
                  <TechText
                    text={t("chat.title")}
                    fontSize={36}
                    fontWeight={600}
                    letterSpacing={-0.05}
                    align="center"
                    reveal="letter"
                    selection
                    labels={false}
                    specks={0}
                    draggable={false}
                    clickKick={false}
                    sweep={false}
                    intro="type"
                    introDuration={1.35}
                    bounce={0.18}
                    className="max-w-full"
                    style={{ width: "min(100%, 760px)", height: "54px" }}
                  />
                </motion.h1>
                <div className="mt-10">
                  <SuggestionCards onPick={(t) => send(t)} />
                </div>
              </motion.div>
            ) : (
              <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto w-full max-w-3xl space-y-5 px-5 py-8">
                {messageStartIndex > 0 && (
                  <div className="flex justify-center pb-1">
                    <button type="button" onClick={() => {
                      if (scrollRef.current) preserveMessageScrollRef.current = { scrollTop: scrollRef.current.scrollTop, scrollHeight: scrollRef.current.scrollHeight };
                      setMessageWindowSize((current) => current + 50);
                    }} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium hudby-border hudby-surface-2 hudby-muted transition-colors hover:hudby-text">
                      Load earlier messages <span className="opacity-60">({messageStartIndex} remaining)</span>
                    </button>
                  </div>
                )}
                {visibleMessages.map((m, visibleIndex) => {
                  const i = messageStartIndex + visibleIndex;
                  if (m.role === "error") {
                    return (
                      <div key={i} className="max-w-[80%]">
                        {m.thinking_status && <ThinkingIndicator botImage={botContext?.image} botName={botContext?.name} modelImage={m.model_image || modelImage} status={m.thinking_status} elapsed={m.thinking_elapsed} />}
                        <div className="ml-11">
                          <ErrorGuideCard code={m.code} message={m.text} onRetry={!busy && i === activeMessages.length - 1 ? retryLast : undefined} retryLabel={t("chat.tryAgain")} />
                        </div>
                      </div>
                    );
                  }
                  if (m.role === "tool") {
                    return (
                      <div key={i} className="assistant-task-card overflow-hidden rounded-xl border hudby-border hudby-surface-2">
                        <div className="flex items-center gap-3 px-3.5 py-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-success-rgb) / .10)", color: "rgb(var(--hudby-success-rgb))" }}>
                            <Check size={14} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="hudby-text text-[12px] font-medium">Action completed</div>
                            <div className="hudby-muted mt-0.5 truncate text-[10.5px]">{m.tool_name || "Connector action"}{m.connector_name ? ` · ${m.connector_name}` : ""}</div>
                          </div>
                          <span className="rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background: "rgb(var(--hudby-success-rgb) / .09)", color: "rgb(var(--hudby-success-rgb))" }}>Completed</span>
                        </div>
                        {m.text && (
                          <details className="border-t hudby-border">
                            <summary className="hudby-muted flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-[10.5px] hover:hudby-text">
                              <span>View action result</span><span className="text-[9px]">Expand</span>
                            </summary>
                            <pre className="hudby-scroll max-h-48 overflow-auto whitespace-pre-wrap break-words px-3.5 pb-3 text-[10.5px] leading-relaxed hudby-text hudby-mono">{m.text}</pre>
                          </details>
                        )}
                      </div>
                    );
                  }
                  if (m.tool_calls && m.tool_calls.length > 0) {
                    const isCurrentApproval = m.approval_status === "pending" && pendingApproval && m.tool_calls[0]?.id === pendingApproval.tool_call.id;
                    const denied = m.approval_status === "denied";
                    const completed = m.approval_status === "approved";
                    return (
                      <div key={i} className="assistant-task-card overflow-hidden rounded-xl border hudby-border hudby-surface-2">
                        <div className="flex items-center gap-3 px-3.5 py-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: denied ? "rgb(var(--hudby-danger-rgb) / .1)" : completed ? "rgb(var(--hudby-success-rgb) / .1)" : "rgb(var(--hudby-accent-rgb) / .12)", color: denied ? "rgb(var(--hudby-danger-rgb))" : completed ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-accent-bright-rgb))" }}>
                            <Wrench size={13} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="hudby-text text-[12px] font-medium">{m.tool_calls[0]?.name || "Connector action"}</div>
                            <div className="hudby-muted mt-0.5 truncate text-[10.5px]">{m.connector_name || "Connected service"}</div>
                          </div>
                          <span className="rounded-full px-2 py-1 text-[9px] font-semibold" style={denied ? { background: "rgb(var(--hudby-danger-rgb) / .09)", color: "rgb(var(--hudby-danger-rgb))" } : completed ? { background: "rgb(var(--hudby-success-rgb) / .09)", color: "rgb(var(--hudby-success-rgb))" } : { background: "rgb(var(--hudby-warning-rgb) / .09)", color: "rgb(var(--hudby-warning-rgb))" }}>
                            {denied ? t("chat.denied") : completed ? t("chat.approved") : t("chat.needsApproval")}
                          </span>
                        </div>
                        {isCurrentApproval && (
                          <div className="border-t p-3 hudby-border">
                            <ToolApprovalCard
                              toolCall={pendingApproval.tool_call}
                              connection={{ provider_name: pendingApproval.provider_name, favicon_url: pendingApproval.favicon_url }}
                              onApprove={handleApprove}
                              onDeny={handleDeny}
                              onAlwaysAllow={handleAlwaysAllow}
                            />
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div key={i} className="group relative">
                      <ChatMessage role={m.role} text={m.text} attachments={m.attachments} sources={m.sources} structuredBlocks={m.structured_blocks} toolSuggestions={m.tool_suggestions} enabledTools={enabledTools} onEnableTool={handleEnableTool} botImage={botContext?.image} botName={botContext?.name} modelImage={m.model_image || modelImage} userImage={profileAvatarUrl} onQuote={setQuoteText} onAction={handleAssistantAction} thinkingStatus={m.thinking_status} thinkingElapsed={m.thinking_elapsed} />
                      {m.role === "assistant" && (
                        <div className="absolute -bottom-5 right-0 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          <button onClick={() => copyMessage(m.text, i)} className="hudby-muted hover:hudby-text flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]">
                            {copiedIdx === i ? <><Check size={11} /> {t("chat.copied")}</> : <><Copy size={11} /> {t("chat.copy")}</>}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {busy && streaming && <ChatMessage role="assistant" text={streaming} isStreaming status={streamingStatus} botImage={botContext?.image} botName={botContext?.name} modelImage={streamingModelImage || modelImage} userImage={profileAvatarUrl} onQuote={setQuoteText} onAction={handleAssistantAction} />}
                {busy && !streaming && <ThinkingIndicator botImage={botContext?.image} botName={botContext?.name} modelImage={streamingModelImage || modelImage} label={streamingStatus || "Thinking"} />}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="relative z-10 px-5 pb-5 pt-2">
          <ChatComposer
            modelOptions={modelOptions}
            attachments={pendingAttachments}
            attachmentUploading={attachmentUploading}
            onAddAttachments={addAttachments}
            onRemoveAttachment={removePendingAttachment}
            value={input}
            onChange={setInput}
            quoteText={quoteText}
            onClearQuote={() => setQuoteText("")}
            onSubmit={(composed) => send(composed)}
            onStop={stop}
            busy={busy}
            modelId={modelId}
            onModelChange={setModelId}
            modelLocked={!!botContext?.model_id}
            costTier={costTier}
            onCostTierChange={setCostTier}
            placeholder={hasChat ? t("chat.placeholderReply") : t("chat.placeholderNew")}
            activeConnectors={activeConnectors}
            onToggleConnector={toggleConnector}
            botContext={botContext}
            onSelectBot={selectBot}
            onClearBot={clearBot}
            onEnabledUrlsChange={setReferenceUrls}
            onSourceContextChange={setSourceContext}
            onSelectedSourcesChange={setSelectedSources}
            sourceSelection={sourceSelection}
            onSourceSelectionChange={setSourceSelection}
            webToolsEnabled={webToolsEnabled}
            onWebToolsEnabledChange={setWebToolsEnabled}
            imageGenerationEnabled={imageGenerationEnabled}
            onImageGenerationEnabledChange={setImageGenerationEnabled}
          />
        </div>
      </div>
    </div>
  );
}