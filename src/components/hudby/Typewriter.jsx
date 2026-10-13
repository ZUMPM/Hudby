import { useState, useEffect, useRef } from "react";

// Simple typewriter animation — types out `text` character by character.
// Restarts automatically when the text changes (e.g. language switch).
export default function Typewriter({ text, speed = 45, delay = 0, className = "", cursorClassName = "" }) {
  const [displayed, setDisplayed] = useState("");
  const [done, setDone] = useState(false);
  const timers = useRef([]);

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setDisplayed("");
    setDone(false);
    if (!text) { setDone(true); return; }

    let i = 0;
    const startTimer = setTimeout(() => {
      const interval = setInterval(() => {
        if (i < text.length) {
          setDisplayed(text.slice(0, i + 1));
          i++;
        } else {
          clearInterval(interval);
          setDone(true);
        }
      }, speed);
      timers.current.push(interval);
    }, delay);
    timers.current.push(startTimer);

    return () => { timers.current.forEach((t) => { clearTimeout(t); clearInterval(t); }); };
  }, [text, speed, delay]);

  return (
    <span className={className}>
      {displayed}
      {!done && <span className={cursorClassName}>|</span>}
    </span>
  );
}