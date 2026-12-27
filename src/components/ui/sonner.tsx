"use client";

import { Toaster as Sonner } from "sonner";

/** Short notes about something that just happened, at the bottom of the screen. `toast()` comes from "sonner". */
export function Toaster() {
  return <Sonner position="bottom-center" offset={24} mobileOffset={{ bottom: 76 }} toastOptions={{ unstyled: true, classNames: {
    toast: "flex w-fit max-w-[min(92vw,460px)] items-center gap-3 rounded-full bg-foreground px-5 py-3 font-sans text-sm font-medium text-background shadow-float mx-auto left-0 right-0", error: "!bg-destructive !text-background",
    actionButton: "ml-1 shrink-0 cursor-pointer whitespace-nowrap font-semibold underline underline-offset-4", icon: "hidden"
  } }} />;
}
