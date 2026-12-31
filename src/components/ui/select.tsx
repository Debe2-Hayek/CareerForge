"use client";

import { AppIcon } from "@/components/app-icons";
import { Select as Radix } from "radix-ui";
import { useRef, useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/* shadcn/ui select in CareerForge's style, and `Choice`: the one list box used by every form. */

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof Radix.Trigger>) {
  return <Radix.Trigger data-slot="select-trigger" className={cn("group flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-[14px] border border-field-line bg-field px-3.5 text-left text-sm font-medium text-foreground transition-[border-color,background-color] duration-150 hover:border-muted-foreground data-[placeholder]:text-muted-foreground data-[state=open]:border-ring focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed aria-invalid:border-destructive", className)} {...props}>
    <span className="truncate">{children}</span>
    <Radix.Icon asChild><span className="size-4 flex-none text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180"><AppIcon name="caretDown" size={16} /></span></Radix.Icon>
  </Radix.Trigger>;
}

export function SelectContent({ className, children, container, ...props }: ComponentProps<typeof Radix.Content> & { container?: Element | null }) {
  return <Radix.Portal container={container}><Radix.Content data-slot="select-content" position="popper" sideOffset={6} collisionPadding={12} className={cn("z-[90] max-h-[min(360px,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) max-w-[min(92vw,420px)] origin-top overflow-hidden rounded-[18px] bg-popover text-popover-foreground shadow-float motion-safe:data-[state=open]:animate-pop motion-safe:data-[state=closed]:animate-unpop", className)} {...props}>
    <Radix.Viewport className="p-1.5">{children}</Radix.Viewport>
  </Radix.Content></Radix.Portal>;
}

export function SelectItem({ className, children, ...props }: ComponentProps<typeof Radix.Item>) {
  return <Radix.Item data-slot="select-item" data-value={props.value} className={cn("relative flex min-h-10 cursor-pointer items-center rounded-xl py-2 pr-9 pl-3 text-sm leading-snug outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[state=checked]:font-semibold pointer-coarse:min-h-11", className)} {...props}>
    <Radix.ItemText>{children}</Radix.ItemText>
    <Radix.ItemIndicator className="absolute right-3"><AppIcon name="check" size={16} /></Radix.ItemIndicator>
  </Radix.Item>;
}

export type Option = readonly [value: string, label: string];
type Group = { label: string; options: readonly Option[] };
// Radix keeps "" for "nothing chosen", so an option whose value is "" travels under this name inside the list.
const NONE = "\u2205";

/**
 * A list box that works like the browser's own <select>: controlled or not, inside a label, and in a form by `name`.
 * An option with an empty value ("All subjects") can be chosen; `placeholder` cannot.
 */
export function Choice({ options, value, defaultValue = "", onValueChange, name, required, disabled, placeholder, short, className, id, ...aria }: {
  options: readonly Option[] | readonly Group[]; value?: string; defaultValue?: string; onValueChange?: (value: string) => void; name?: string; required?: boolean; disabled?: boolean; placeholder?: string; /** Makes it a small filter: this word while nothing is chosen, filled once something is. */ short?: string; className?: string; id?: string;
  "aria-label"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string;
}) {
  const [own, setOwn] = useState(defaultValue);
  // Inside an open dialog the list must open in that dialog: everything else is behind it.
  const [dialog, setDialog] = useState<Element | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = value ?? own;
  const groups = options.length && "options" in options[0] ? options as readonly Group[] : [{ label: "", options: options as readonly Option[] }];
  const empty = groups.some(group => group.options.some(([key]) => key === ""));
  // Written by us, so the choice is already in the page from the server; Radix alone fills it in only once its script runs.
  const chosen = groups.flatMap(group => [...group.options]).find(([key]) => key === current)?.[1];
  const item = ([key, label]: Option) => <SelectItem key={key} value={key || NONE}>{label}</SelectItem>;
  return <span className={cn("relative block min-w-0", className)}>
    <Radix.Root value={current || (empty ? NONE : "")} disabled={disabled} onOpenChange={open => { if (open) setDialog(trigger.current?.closest("dialog, [role=dialog]") ?? null); }}
      onValueChange={next => { const real = next === NONE ? "" : next; setOwn(real); onValueChange?.(real); }}>
      <SelectTrigger ref={trigger} id={id} {...aria} className={short ? cn("min-h-10 w-auto gap-1.5 rounded-full border-transparent bg-secondary pr-2.5 pl-4 hover:border-transparent hover:bg-accent pointer-coarse:min-h-11", current && "bg-primary text-primary-foreground hover:bg-primary [&_svg]:text-current") : undefined}>{short && !current ? short : <Radix.Value placeholder={placeholder ?? "Choose"}>{chosen}</Radix.Value>}</SelectTrigger>
      <SelectContent container={dialog ?? undefined}>{groups.map(group => group.label
        ? <Radix.Group key={group.label}><Radix.Label className="px-3 pt-3 pb-1.5 text-[12.5px] text-muted-foreground">{group.label}</Radix.Label>{group.options.map(item)}</Radix.Group>
        : group.options.map(item))}</SelectContent>
    </Radix.Root>
    {/* Carries the value in a form, and lets the browser point at a required choice that is still empty. */}
    {name && <input tabIndex={-1} aria-hidden="true" name={name} value={current} required={required} onChange={() => {}} onFocus={() => trigger.current?.focus()} className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0" style={{ width: 1, height: 1, minHeight: 0, padding: 0, border: 0 }} />}
  </span>;
}
