import { AppIcon, type IconName } from "./app-icons";

const icons: Record<string, IconName> = { react: "react", javascript: "javascript", python: "python", html: "html", css: "css", sql: "sql" };
/** The icon of a skill with a check. A skill published later without one of its own gets the skill-check seal. */
export function SkillIcon({ skill, size }: { skill: string; size?: number }) {
  return <AppIcon name={icons[skill.trim().toLowerCase()] ?? "checks"} size={size} />;
}
