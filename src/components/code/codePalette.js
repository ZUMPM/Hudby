// Shared palette for the code-page chat columns. Re-exports the theme-aware
// hook from the home chat composer so builder/code chats match it in both
// dark and light mode. `C` is kept as the dark palette for any static use.
export { useChatPalette, PALETTE_DARK, PALETTE_LIGHT } from "@/components/hudby/chatPalette";
export { PALETTE_DARK as C } from "@/components/hudby/chatPalette";