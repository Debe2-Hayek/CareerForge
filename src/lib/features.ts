/** Product navigation and report traceability. Status describes functionality, not page existence. */
export type FeatureIcon = "overview" | "profile" | "checks" | "jobs" | "applications" | "cv" | "compass" | "courses" | "roadmap" | "workshops" | "projects" | "analysis" | "portfolio" | "agent" | "outcomes" | "assistant" | "simulator";
export type FeatureStatus = "Available" | "Pilot" | "Planned" | "Stretch";
export type Feature = {
  id: string; label: string; href: string; icon: FeatureIcon; group: string;
  module: string; status: FeatureStatus; description: string;
};
export const featureGroups = ["Workspace", "Career", "Learning", "Documents", "Applications", "Explore"] as const;
export const features: readonly Feature[] = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: "overview", group: "Workspace", module: "Workspace", status: "Available", description: "Your saved profile, skill matches and tracked roles in one place." },
  { id: "profile", label: "My profile", href: "/account", icon: "profile", group: "Workspace", module: "M1", status: "Available", description: "Edit your private profile, self-reported skills, education and work history. Projects, certifications and preferences remain planned." },
  { id: "career-analysis", label: "Career analysis", href: "/career-analysis", icon: "compass", group: "Career", module: "M2", status: "Pilot", description: "See which careers you are closest to, with every gap ranked Critical, Important or Optional and an optional AI coach." },
  { id: "skill-checks", label: "Skill checks", href: "/skill-checks", icon: "checks", group: "Career", module: "Assessment pilot", status: "Pilot", description: "Short checks for the skills on your profile, with no time limit. A pass makes the skill Verified on your profile, CV and portfolio." },
  { id: "academic-planner", label: "Academic planner", href: "/academic-planner", icon: "courses", group: "Learning", module: "M3", status: "Available", description: "Track your courses, credits and grades, and see which course helps your career most." },
  { id: "learning-roadmap", label: "Learning roadmap", href: "/learning-roadmap", icon: "roadmap", group: "Learning", module: "M5 pilot", status: "Pilot", description: "Personalised, free learning paths with progress tracking, projects and portfolio evidence, plus career roadmaps that compare your profile with a target role." },
  { id: "workshops", label: "Workshops", href: "/workshops", icon: "workshops", group: "Learning", module: "M5", status: "Available", description: "Free, hands-on computer science workshops: verified live sessions and self-paced practice you can start today." },
  { id: "projects", label: "Project ideas", href: "/learning-roadmap/projects", icon: "projects", group: "Learning", module: "M5", status: "Available", description: "Projects picked to practise several of your skill gaps at once, plus briefs for every level and step-by-step tutorials." },
  { id: "documents", label: "CV & Portfolio", href: "/documents", icon: "cv", group: "Documents", module: "M6", status: "Pilot", description: "Create an editable CV and portfolio with shared details, styles and PDF output. Generate with AI turns your notes into CV and portfolio text, keeping only facts found in your notes." },
  { id: "cv-analysis", label: "CV analysis", href: "/cv-analysis", icon: "analysis", group: "Documents", module: "M6", status: "Pilot", description: "See how your saved profile matches a job: a clear score, the missing skills and your next steps, with an optional AI explanation." },

  { id: "jobs", label: "Find opportunities", href: "/jobs", icon: "jobs", group: "Applications", module: "M4", status: "Available", description: "Search live computer science openings, from web and AI to security and support: Lebanon, the region, remote and abroad. Sorted by how well they fit you, with the reasons." },
  { id: "applications", label: "Applications", href: "/applications", icon: "applications", group: "Applications", module: "M7", status: "Available", description: "Save roles and update application statuses manually in your private tracker." },
  { id: "application-agent", label: "Application agent", href: "/application-agent", icon: "agent", group: "Applications", module: "M7", status: "Pilot", description: "Fits your whole CV to a job you saved and writes a cover letter, using only facts from your profile and CV. You approve it, then practise sending it to a fictional employer. Real employers get nothing." },
  { id: "application-insights", label: "Application insights", href: "/application-insights", icon: "outcomes", group: "Applications", module: "M7", status: "Available", description: "See who replies, where your applications stop and what to do next, counted from your own tracker." },
  { id: "career-assistant", label: "AI assistant", href: "/career-assistant", icon: "assistant", group: "Explore", module: "M9", status: "Pilot", description: "Ask career questions. Answers name their sources in CareerForge's roadmaps and use only the parts of your profile you choose to share." },
  { id: "graduation-simulator", label: "Graduation simulator", href: "/graduation-simulator", icon: "simulator", group: "Learning", module: "M8", status: "Available", description: "See when you graduate, and what failing or delaying a course would change." },
];
export function isPrivateFeaturePath(path: string): boolean {
  return path === "/features" || path === "/admin" || path.startsWith("/admin/") || path.startsWith("/account/") || path.startsWith("/learning-roadmap/") || path === "/cv" || path === "/portfolio" || path.startsWith("/cv/") || path.startsWith("/portfolio/") || features.some(feature => feature.href === path);
}
