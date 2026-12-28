import { icons } from "@/data/icons";
import { LEAF_TURNS, SMALL_LEAF } from "./clover";

/** Every icon in the app, from one family (Phosphor), plus the assistant's own clover mark. Add icons in scripts/build-icons.mjs. */
export type IconName = keyof typeof icons | "assistant";

/** Decorative by design: the text or the label beside it says what it means. It takes the colour of the text around it. */
export function AppIcon({ name, size = 20 }: { name: IconName; size?: number | string }) {
  const icon: { line: string; soft?: string } | null = name === "assistant" ? null : icons[name];
  return <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" stroke="none" aria-hidden="true" focusable="false">
    {icon
      ? <>{icon.soft && <path d={icon.soft} fill="currentColor" stroke="none" opacity=".2" />}<path d={icon.line} fill="currentColor" stroke="none" /></>
      : <g transform="translate(128 132) scale(2.3)">{LEAF_TURNS.map(turn => <path key={turn} transform={`rotate(${turn})`} d={SMALL_LEAF} />)}</g>}
  </svg>;
}

/** A small icon that sits inside a line of text and grows with it. */
export const InlineIcon = ({ name }: { name: IconName }) => <span className="icon-inline"><AppIcon name={name} size="1em" /></span>;
export const Tick = () => <AppIcon name="check" size="1em" />;
