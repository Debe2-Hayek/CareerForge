/**
 * The guide's words and rules. Every text is fixed and was approved by the owner: the tour is not written by an AI, so it
 * cannot describe a button that does not exist. The same texts are searched by the AI assistant (lib/assistant/knowledge.ts).
 * A stop points at the first visible element that matches `target`; without one the card is shown in the middle.
 */
export type Stop = { href: string; title: string; text: string; target: string };
export type PageHelp = { name: string; about: string; start: string; tip: string };

export const intro = { title: "Hi, I'm your guide", text: "I'll show you the six main pages. It takes about two minutes, and you can stop any time." };
export const outro = { title: "You're ready", text: "Start with your profile, because everything else uses it. I'm here in the corner if you need me." };
export const stops: Stop[] = [
  { href: "/account", target: '[data-guide="profile"]', title: "Start with you", text: "Add your skills, studies and work. AI can fill this in from your CV, and you choose what to save." },
  { href: "/career-analysis", target: '[data-guide="careers"]', title: "Find your direction", text: "See which careers you're closest to and which skills are missing, with the most important first." },
  { href: "/learning-roadmap", target: '[data-guide="roadmaps"]', title: "Learn what's missing", text: "Follow a path one topic at a time, with free courses. Your progress is saved." },
  { href: "/skill-checks", target: '[data-guide="checks"] > :first-child', title: "Prove a skill", text: "Answer five questions about one skill. Get four right, and it shows as Verified on your profile." },
  { href: "/documents", target: '[data-guide="notes"]', title: "Show your work", text: "Write rough notes and AI turns them into a CV and a portfolio. You can edit every word." },
  { href: "/jobs", target: '[data-guide="jobs"] > :first-child', title: "Find a job that fits", text: "Jobs are sorted by how well they fit you. You apply on the employer's own site." }
];
/** The tour is the welcome, the stops, and the goodbye. */
export const LAST_STEP = stops.length + 1;

const about = (href: string) => stops.find(stop => stop.href === href)!.text;
export const pageHelp: Record<string, PageHelp> = {
  "/dashboard": { name: "Overview", about: "See your progress and next steps at a glance.", start: "Do the \"Next step\" at the top.", tip: "Come back here whenever you're not sure what to do." },
  "/account": { name: "My profile", about: about("/account"), start: "List three or more skills you've really used.", tip: "Send proof, such as a diploma, to have it reviewed." },
  "/career-analysis": { name: "Career analysis", about: about("/career-analysis"), start: "Open your closest career and look at the Critical gaps.", tip: "\"Explain with AI\" puts the result in plain words." },
  "/learning-roadmap": { name: "Learning roadmap", about: about("/learning-roadmap"), start: "Choose a career, or start from a job you like.", tip: "Each roadmap has projects you can add to your portfolio." },
  "/skill-checks": { name: "Skill checks", about: about("/skill-checks"), start: "Choose the skill you know best. There's no time limit.", tip: "Not ready? Open the skill's free roadmap first." },
  "/documents": { name: "CV & Portfolio", about: about("/documents"), start: "Replace the example notes with your own.", tip: "Read it before you share it, because AI can make mistakes." },
  "/jobs": { name: "Find opportunities", about: about("/jobs"), start: "Search for a job title and look for \"Strong match\".", tip: "Save jobs you like so you can compare them later." }
};

export type Box = { left: number; top: number; width: number; height: number };
type Size = { width: number; height: number };
const GAP = 24, EDGE = 16, PAD = 8, PHONE = 760, BAR = 72;

/** How far to scroll so the target can be seen together with the card. 0 = it already can. */
export function scrollNeeded(target: Box, card: Size, view: Size): number {
  const room = view.width <= PHONE ? view.height - card.height - EDGE * 2 : view.height - EDGE;
  if (target.top >= BAR && target.top + target.height <= room) return 0;
  const spare = room - BAR - target.height;
  return target.top - BAR - PAD - (view.width <= PHONE ? 0 : Math.max(0, spare / 2));
}

/** The bright area around the target, and the card beside it: right, left, below or above, never over it if there is room. On a phone the card sits at the bottom (CSS). */
export function placeCard(target: Box, card: Size, view: Size): { spot: Box; card: { left: number; top: number } | null } {
  const phone = view.width <= PHONE;
  const bottom = phone ? view.height - card.height - EDGE * 2 : view.height - PAD;
  const left = Math.max(4, target.left - PAD), top = Math.max(4, target.top - PAD);
  const spot = { left, top, width: Math.min(view.width - 4, target.left + target.width + PAD) - left, height: Math.max(40, Math.min(bottom, target.top + target.height + PAD) - top) };
  if (phone) return { spot, card: null };
  const clamp = (value: number, size: number, room: number) => Math.max(EDGE, Math.min(value, room - size - EDGE));
  const y = clamp(spot.top, card.height, view.height), x = clamp(spot.left, card.width, view.width);
  const right = spot.left + spot.width + GAP, before = spot.left - GAP - card.width, below = spot.top + spot.height + GAP, above = spot.top - GAP - card.height;
  if (right + card.width + EDGE <= view.width) return { spot, card: { left: right, top: y } };
  if (before >= EDGE) return { spot, card: { left: before, top: y } };
  if (below + card.height + EDGE <= view.height) return { spot, card: { left: x, top: below } };
  if (above >= EDGE) return { spot, card: { left: x, top: above } };
  return { spot, card: { left: view.width - card.width - EDGE, top: view.height - card.height - EDGE } };
}
