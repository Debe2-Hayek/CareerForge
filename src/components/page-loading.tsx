"use client";

import { AppShell } from "./app-shell";
import { Skeleton } from "./ui/skeleton";

/** The page's own frame while its content is on the way: the menu stays where it is and nothing jumps. */
export function PageLoading() {
  return <AppShell pageTitle="" loading>
    <div className="page-loading" role="status"><span className="sr-only">Loading</span>
      <Skeleton className="h-10 w-72 max-w-[70%]" /><Skeleton className="mt-4 h-5 w-[460px] max-w-full" />
      <div><Skeleton className="h-44" /><Skeleton className="h-44" /><Skeleton className="h-44" /></div><Skeleton className="h-64" />
    </div>
  </AppShell>;
}
