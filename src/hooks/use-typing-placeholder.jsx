import { useState, useEffect, useRef } from "react";

// Typing animation for chat placeholder text. Cycles through prompts with a
// typewriter effect: type → pause → delete → next prompt. Subtle and gentle.
export function useTypingPlaceholder(prompts, opts = {}) {
  const { typeSpeed = 70, deleteSpeed = 35, pauseDuration = 2500, startDelay = 800 } = opts;
  const [text, setText] = useState("");
  const [phase, setPhase] = useState("waiting"); // waiting | typing | pausing | deleting
  const [index, setIndex] = useState(0);
  const promptsRef = useRef(prompts);
  promptsRef.current = prompts;

  useEffect(() => {
    const current = promptsRef.current[index % promptsRef.current.length];
    let timer;

    if (phase === "waiting") {
      timer = setTimeout(() => setPhase("typing"), startDelay);
    } else if (phase === "typing") {
      if (text.length < current.length) {
        timer = setTimeout(() => setText(current.slice(0, text.length + 1)), typeSpeed);
      } else {
        timer = setTimeout(() => setPhase("pausing"), pauseDuration);
      }
    } else if (phase === "pausing") {
      timer = setTimeout(() => setPhase("deleting"), pauseDuration);
    } else if (phase === "deleting") {
      if (text.length > 0) {
        timer = setTimeout(() => setText(current.slice(0, text.length - 1)), deleteSpeed);
      } else {
        setIndex((i) => (i + 1) % promptsRef.current.length);
        setPhase("typing");
      }
    }

    return () => clearTimeout(timer);
  }, [text, phase, index, typeSpeed, deleteSpeed, pauseDuration, startDelay]);

  return text;
}