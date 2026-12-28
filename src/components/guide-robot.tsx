"use client";

import { useEffect, useId, useRef } from "react";

/** The guide's robot, drawn for CareerForge. Motion is in guide.css; `still` stops all of it. Decorative: its button has the name. */
export function GuideRobot({ still = false, watch = false }: { still?: boolean; /** The eyes follow the mouse. */ watch?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const eyes = useRef<SVGGElement>(null);
  useEffect(() => {
    const look = eyes.current;
    if (!look || still || !watch) return;
    let frame = 0;
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = look.ownerSVGElement!.getBoundingClientRect();
        const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height * .36, far = Math.hypot(x, y) || 1, pull = Math.min(1, far / 160);
        look.style.transform = `translate(${x / far * 4 * pull}px, ${y / far * 3 * pull}px)`;
      });
    };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => { window.removeEventListener("pointermove", follow); cancelAnimationFrame(frame); look.style.transform = ""; };
  }, [still, watch]);
  const skin = `url(#${id}s)`;
  return <svg className="guide-robot" data-still={still || undefined} viewBox="0 0 120 154" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={`${id}s`} cx=".34" cy=".24" r=".95"><stop offset="0" stopColor="#a9d3dc" /><stop offset=".45" stopColor="#6fa5b3" /><stop offset="1" stopColor="#3b6877" /></radialGradient>
      <linearGradient id={`${id}g`} x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stopColor="#39454a" /><stop offset=".45" stopColor="#151b1e" /><stop offset="1" stopColor="#0b0f11" /></linearGradient>
      <radialGradient id={`${id}d`}><stop offset="0" stopOpacity=".5" /><stop offset="1" stopOpacity="0" /></radialGradient>
    </defs>
    <ellipse className="robot-shadow" cx="60" cy="146" rx="25" ry="5" fill={`url(#${id}d)`} />
    <g className="robot-float">
      <path className="robot-arm" d="M42 91c-9 1-14 12-13 25 .4 6 6 7 8.500 2 3-6 7-13 8-21z" fill={skin} />
      <path className="robot-hand" d="M78 91c9 1 14 12 13 25-.4 6-6 7-8.500 2-3-6-7-13-8-21z" fill={skin} />
      <path d="M39 95c0-7 9-10 21-10s21 3 21 10c0 22-9 39-21 39S39 117 39 95z" fill={skin} />
      <path d="M53 104.500l5 5 9-10" fill="none" stroke="#c5ed85" strokeWidth="3.600" strokeLinecap="round" strokeLinejoin="round" />
      <g className="robot-head">
        <path d="M60 23V13" stroke="#5b909f" strokeWidth="3" /><circle className="robot-light" cx="60" cy="8" r="5" fill="#c5ed85" /><rect x="50" y="19" width="20" height="7" rx="3.500" fill="#5b909f" />
        <rect x="15" y="22" width="90" height="64" rx="31" fill={skin} /><rect x="25" y="36" width="70" height="40" rx="19" fill={`url(#${id}g)`} />
        <path d="M34 45c4-4 10-5.500 17-5.500" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2.600" strokeLinecap="round" />
        <g className="robot-look" ref={eyes}>
          <g className="robot-eyes" fill="#5fe3f5"><path d="M37 58a7.500 7.500 0 0 1 15 0 1.500 1.500 0 0 1-1.500 1.500h-12A1.500 1.500 0 0 1 37 58z" /><path d="M68 58a7.500 7.500 0 0 1 15 0 1.500 1.500 0 0 1-1.500 1.500h-12A1.500 1.500 0 0 1 68 58z" /></g>
          <path d="M55 63.500q5 5 10 0" fill="none" stroke="#5fe3f5" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    </g>
  </svg>;
}
