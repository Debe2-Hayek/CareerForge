"use client";

import { AnimatePresence, LazyMotion, MotionConfig, m } from "motion/react";
import type { ComponentProps, ReactNode } from "react";

// Loaded after the page works, so motion never delays reading or pressing anything.
const load = () => import("./motion-features").then(file => file.default);
const spring = { type: "spring", stiffness: 420, damping: 38, mass: .8 } as const;

/** A list whose rows slide into their new place when one is added or removed. Rows that are there from the start do not animate. */
export function MotionList({ children, onExitComplete }: { children: ReactNode; /** After a removed row is gone. */ onExitComplete?: () => void }) {
  return <LazyMotion features={load}><MotionConfig reducedMotion="user" transition={spring}><AnimatePresence initial={false} mode="popLayout" onExitComplete={onExitComplete}>{children}</AnimatePresence></MotionConfig></LazyMotion>;
}

/** One row of a `MotionList`; give it a stable `key`. */
export function MotionRow({ children, ...props }: ComponentProps<typeof m.article>) {
  return <m.article layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .97, transition: { duration: .16 } }} {...props}>{children}</m.article>;
}

/** A heading between the rows of a `MotionList`; it moves out of the way with them. */
export function MotionHeading({ children, ...props }: ComponentProps<typeof m.h2>) {
  return <m.h2 layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .12 } }} {...props}>{children}</m.h2>;
}
