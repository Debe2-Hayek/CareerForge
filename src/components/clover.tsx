import type { CSSProperties } from "react";

/**
 * CareerForge's mark, also used by the assistant: a black five-leaf clover with a white edge, drawn from the owner's picture.
 * The same shapes are in src/app/icon.svg (browser tab). One leaf points up from the centre at 0 0; the others are turns of it.
 */
export const LEAF = "M0 0L-6.5-9C-7-16.5-13.6-20.4-17.4-26.6C-22.6-35.4-19.4-48.4-9.4-48.5C-4.8-48.5-1.4-46.4 0-43C1.4-46.4 4.8-48.5 9.4-48.5C19.4-48.4 22.6-35.4 17.4-26.6C13.6-20.4 7-16.5 6.5-9Z";
/** Slimmer, so the gaps between the leaves stay open below 40 pixels. */
export const SMALL_LEAF = "M0 0L-5.4-9C-5.6-16.5-11-20.4-14.8-26.6C-20.4-35.4-18.4-49-9.2-49C-4.8-49-1.4-46.4 0-41.5C1.4-46.4 4.8-49 9.2-49C18.4-49 20.4-35.4 14.8-26.6C11-20.4 5.6-16.5 5.4-9Z";
/** The engraved strokes along the edge and across the middle of a leaf. */
const LINES = "M-7.5-46.6l-1 4.5M-10.5-46.8l.3 3.2M-13.3-46.1l1.7 4.3M-15.9-44.5l2 2.5M-17.9-42.3l3.8 2.6M-19.2-39.6l3.1.9M-19.6-36.6h4.6M-19.2-33.6l3.1-.9M-17.9-30.9l3.8-2.6M7.5-46.6l1 4.5M10.5-46.8l-.3 3.2M13.3-46.1l-1.7 4.3M15.9-44.5l-2 2.5M17.9-42.3l-3.8 2.6M19.2-39.6l-3.1.9M19.6-36.6h-4.6M19.2-33.6l-3.1-.9M17.9-30.9l-3.8-2.6M-7.5-23.4l-.8-3M-5-24.1l-.6-4.2M-2.5-24.8l-.3-3M0-25.5v-4.2M2.5-24.8l.3-3M5-24.1l.6-4.2M7.5-23.4l.8-3";
export const LEAF_TURNS = [0, 72, 144, 216, 288];

/** Live: it turns very slowly. Thinking: its leaves also breathe one after the other. Reduced motion keeps it still. */
export function Clover({ size, live = false, thinking = false }: { size: number; live?: boolean; thinking?: boolean }) {
  const large = size >= 40, leaf = large ? LEAF : SMALL_LEAF;
  return <svg className={`clover${large ? "" : " is-small"}${live ? " is-live" : ""}${thinking ? " is-thinking" : ""}`} viewBox="0 0 110 110" width={size} height={size} aria-hidden="true" focusable="false">
    <g className="clover-turn"><g transform="translate(55 55)">
      {LEAF_TURNS.map(turn => <path key={turn} className="clover-edge" transform={`rotate(${turn})`} d={leaf} />)}
      <circle className="clover-heart" r="9" />
      {LEAF_TURNS.map((turn, k) => <g key={turn} transform={`rotate(${turn})`}>
        <g className="clover-leaf" style={{ "--k": k } as CSSProperties}><path d={leaf} />{large && <path className="clover-lines" d={LINES} />}</g>
      </g>)}
    </g></g>
  </svg>;
}
