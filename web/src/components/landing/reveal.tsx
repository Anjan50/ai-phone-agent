"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

/** Fades a block in the first time it scrolls into view. Stays put when motion is reduced. */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.3, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

/** Lets a block drift a little slower than the page as you scroll. Used once, on the hero picture. */
export function Drift({ children, className }: { children: React.ReactNode; className?: string }) {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 600], [0, 48]);
  const reduced = useReducedMotion();
  return <motion.div className={className} style={reduced ? undefined : { y }}>{children}</motion.div>;
}
