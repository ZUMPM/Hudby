import { useTheme } from "./ThemeProvider";

// Shared chat-composer palette. Dark mirrors the original purple-tinted dark
// look; light is a clean white/lavender variant. Used by the home composer,
// the code/webapp builder chat boxes, and the chat-bar popups so they all
// swap together when the theme changes.

export const PALETTE_DARK = {
  bg: "#16131c",
  surface: "#1a1722",
  border: "#2c2738",
  borderLit: "#3d3550",
  text: "#e0dce8",
  muted: "#7b7585",
  sparkle: "#a695c5",
  icon: "#8b839b",
  iconActive: "#a695c5",
  pillBg: "#231f2b",
  pillBorder: "#2c2738",
  send: "#4a3875",
  sendLit: "#5b4496",
  shadowLit: "0 10px 40px -16px rgba(74,56,117,0.5), 0 0 0 1px rgba(74,56,117,0.15)",
  shadowRest: "0 6px 24px -14px rgba(0,0,0,0.6)",
  sendShadow: "0 4px 16px -3px rgba(74,56,117,0.7)",
};

export const PALETTE_LIGHT = {
  bg: "#ffffff",
  surface: "#ffffff",
  border: "#e5e7eb",
  borderLit: "#c4b5fd",
  text: "#1f2937",
  muted: "#6b7280",
  sparkle: "#7c3aed",
  icon: "#6b7280",
  iconActive: "#7c3aed",
  pillBg: "#f4f5f8",
  pillBorder: "#e5e7eb",
  send: "#4a3875",
  sendLit: "#5b4496",
  shadowLit: "0 10px 40px -16px rgba(124,58,237,0.25), 0 0 0 1px rgba(124,58,237,0.12)",
  shadowRest: "0 6px 24px -14px rgba(0,0,0,0.12)",
  sendShadow: "0 4px 16px -3px rgba(124,58,237,0.35)",
};

export function useChatPalette() {
  const { theme } = useTheme();
  return theme === "light" ? PALETTE_LIGHT : PALETTE_DARK;
}