"use client";

import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { useState } from "react";

const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  x: Math.cos((i / 28) * Math.PI * 2) * (90 + (i % 4) * 25),
  y: Math.sin((i / 28) * Math.PI * 2) * (70 + (i % 3) * 25) - 40,
  color: i % 3 === 0 ? "#c8102e" : i % 3 === 1 ? "#ffffff" : "#d9a441",
  rot: (i * 47) % 360,
}));

/** Tap-to-open gift box. Calls onOpen once the lid flies off. */
export function GiftUnwrap({ onOpen }: { onOpen: () => void }) {
  const [opening, setOpening] = useState(false);
  const reduce = useReducedMotion();

  function start() {
    if (opening) return;
    setOpening(true);
    setTimeout(onOpen, reduce ? 0 : 900);
  }

  return (
    <div className="flex flex-col items-center py-6">
      <button
        onClick={start}
        aria-label="Open your gift"
        className="relative h-56 w-56 focus:outline-none"
      >
        {/* confetti */}
        <AnimatePresence>
          {opening &&
            CONFETTI.map((c, i) => (
              <motion.span
                key={i}
                className="absolute left-1/2 top-1/2 h-2.5 w-1.5 rounded-sm"
                style={{ background: c.color, boxShadow: "0 0 0 1px rgba(200,16,46,.25)" }}
                initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                animate={{ x: c.x, y: c.y, opacity: 0, rotate: c.rot }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            ))}
        </AnimatePresence>

        {/* box */}
        <motion.div
          className="absolute bottom-0 left-1/2 h-36 w-44 -translate-x-1/2 rounded-b-2xl bg-santa shadow-xl"
          animate={opening ? { scale: [1, 1.06, 1] } : { rotate: [0, -2, 2, -1, 0] }}
          transition={opening ? { duration: 0.4 } : { duration: 1.6, repeat: Infinity, repeatDelay: 1.2 }}
        >
          <div className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2 bg-white" />
        </motion.div>

        {/* lid */}
        <motion.div
          className="absolute left-1/2 top-[52px] h-12 w-52 -translate-x-1/2 rounded-xl bg-santa-deep shadow-lg"
          animate={opening ? { y: -140, rotate: -25, opacity: 0 } : { y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >
          <div className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2 bg-white" />
          <div className="absolute -top-7 left-1/2 flex -translate-x-1/2 gap-1">
            <span className="h-8 w-10 rotate-[-25deg] rounded-full border-[6px] border-white" />
            <span className="h-8 w-10 rotate-[25deg] rounded-full border-[6px] border-white" />
          </div>
        </motion.div>
      </button>
      <p className="mt-4 font-festive text-2xl text-santa">{opening ? "Ho ho ho!" : "Tap the gift to open"}</p>
    </div>
  );
}
