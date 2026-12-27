"use client";

import { DropdownMenu as Radix } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/* shadcn/ui menu in CareerForge's style. */
export const DropdownMenu = Radix.Root;
export const DropdownMenuTrigger = Radix.Trigger;

export function DropdownMenuContent({ className, container, ...props }: ComponentProps<typeof Radix.Content> & { container?: Element | null }) {
  return <Radix.Portal container={container}><Radix.Content data-slot="dropdown-menu" sideOffset={8} collisionPadding={12} className={cn("z-[90] min-w-56 rounded-[20px] bg-popover p-1.5 text-popover-foreground shadow-float outline-none motion-safe:data-[state=open]:animate-pop motion-safe:data-[state=closed]:animate-unpop", className)} {...props} /></Radix.Portal>;
}
export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof Radix.Item>) {
  return <Radix.Item className={cn("flex min-h-10 cursor-pointer items-center gap-3 rounded-[14px] px-3 text-sm font-medium outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent pointer-coarse:min-h-11 [&_svg]:size-[18px] [&_svg]:text-muted-foreground", className)} {...props} />;
}
export function DropdownMenuSeparator({ className }: { className?: string }) { return <Radix.Separator className={cn("mx-3 my-1.5 h-px bg-border", className)} />; }
