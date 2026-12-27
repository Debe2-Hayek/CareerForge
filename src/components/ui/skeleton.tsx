import { cn } from "@/lib/utils";

/** A quiet shape in place of something still loading. */
export function Skeleton({ className }: { className?: string }) { return <span aria-hidden="true" className={cn("block rounded-2xl bg-secondary motion-safe:animate-pulse", className)} />; }
