import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Mic, Square } from "lucide-react";

const C = { icon: "#8b839b", sparkle: "#a695c5" };

// Speech-to-text via the browser Web Speech API. Click to start talking —
// the transcript streams into the composer input. Click again to stop.
export default function VoiceButton({ value, onChange }) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const recRef = useRef(null);
  const baseRef = useRef("");

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setSupported(false); return; }
    setSupported(true);
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || "en-US";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const tr = e.results[i];
        if (tr.isFinal) baseRef.current += tr[0].transcript;
        else interim += tr[0].transcript;
      }
      const next = (baseRef.current + " " + interim).replace(/^\s+/, "");
      onChange?.(next);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    return () => { try { rec.stop(); } catch {} };
  }, [onChange]);

  const toggle = () => {
    const rec = recRef.current;
    if (!rec) return;
    if (listening) {
      rec.stop();
      setListening(false);
      baseRef.current = "";
    } else {
      baseRef.current = value ? value.replace(/\s+$/, "") + " " : "";
      try { rec.start(); setListening(true); } catch {}
    }
  };

  return (
    <motion.button
      whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
      onClick={toggle}
      disabled={!supported}
      title={supported ? "Voice input — click and speak" : "Voice input not supported in this browser"}
      aria-label="Voice input"
      className="relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-40"
      style={{
        color: listening ? "#fff" : C.icon,
        background: listening ? "linear-gradient(135deg, rgba(139,92,246,0.95), rgba(109,40,217,0.85))" : "transparent",
        boxShadow: listening ? "0 0 16px rgba(139,92,246,0.6)" : "none",
      }}
    >
      {listening && (
        <span className="absolute inset-0 rounded-lg animate-ping" style={{ background: "rgba(139,92,246,0.35)" }} />
      )}
      {listening ? (
        <Square size={14} fill="currentColor" className="relative" />
      ) : (
        <Mic size={16} className="relative" />
      )}
    </motion.button>
  );
}