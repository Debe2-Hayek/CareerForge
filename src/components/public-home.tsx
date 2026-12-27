import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { LandingNav } from "./landing-nav";
import { Spotlight } from "./spotlight";
import { ForgeShowcase } from "./forge-showcase";
import type { IconName } from "./app-icons";
import { PhoneScreen } from "./phone-screen";
import { ScreenSearch, type Wish } from "./screen-search";
import { DemoAssistant, DemoChecks, DemoCv, DemoJobs, DemoLearning, DemoPortfolio, DemoProfile, DemoTracker, DemoWorkshops } from "./feature-demos";
import { roadmaps, roleRoadmaps, skillRoadmaps, topicCount } from "@/lib/roadmaps/catalog";
import { curatedWorkshops } from "@/data/workshops/curated";
import { statuses } from "@/lib/demo-workspace";
import { fieldKeys } from "@/lib/jobs/fields";

const glyphs = {
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-3a8 6 0 0 1 16 0v3",
  checks: "M12 3l8 4v5c0 5-8 9-8 9s-8-4-8-9V7z M8 12l3 3 5-6",
  jobs: "M3 7h18v14H3z M8 7V3h8v4 M3 12h18 M10 12v3h4v-3",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M15.5 8.5l-2 5-5 2 2-5z"
} as const;

function Glyph({ name }: { name: keyof typeof glyphs }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyphs[name]} /></svg>;
}

const vars = (values: Record<string, string>) => values as unknown as CSSProperties;

const marqueeItems = ["Verified profile", "Skill checks", "Document check", "CV vs job match", "Career paths", "Workshop certificates", "AI career assistant", "Live jobs", "Learning roadmaps"];

const steps = [
  { n: "01", icon: "profile", title: "Build your profile", text: "Education, work, skills and languages in one private account. A CV can fill it in for you." },
  { n: "02", icon: "checks", title: "Prove it", text: "Send proof, pass skill checks and earn workshop certificates. Each fact gets a badge." },
  { n: "03", icon: "compass", title: "Choose a direction", text: "See which careers fit you, what you already have and the free path to the rest." },
  { n: "04", icon: "jobs", title: "Apply with proof", text: "Match live jobs, fix the gaps, and share a checked-profile link employers can trust." }
] as const;

const principles = [
  { n: "01", title: "Private by default", text: "Your profile lives in an owner-only account. Nothing is shared unless you choose to share it." },
  { n: "02", title: "Evidence before claims", text: "A skill reaches your CV after you complete a supported check, and learning steps say plainly what they cannot prove." },
  { n: "03", title: "Honest about every badge", text: "Each badge says how it was checked. AI only suggests and never decides; demo roles are labelled; CareerForge never applies for you." }
];

function SkillRow({ label, state, width, delay, pending = false }: { label: string; state: string; width: string; delay: string; pending?: boolean }) {
  return <div className={`lp-skill ${pending ? "is-pending" : "is-done"}`}>
    <div className="lp-skill-top"><span>{label}</span><span>{state}</span></div>
    <div className="lp-bar"><i style={vars({ "--w": width, "--d": delay })} /></div>
  </div>;
}

function HeroMock() {
  return <div className="lp-mock" role="img" aria-label="Illustration of a sample CareerForge profile: three of four skill checks complete, a CV preview and an interview status on a demo role.">
    <div className="lp-mock-glow" aria-hidden="true" />
    <div className="lp-card lp-card-main" aria-hidden="true">
      <div className="lp-card-bar"><span className="lp-dots"><i /><i /><i /></span><span>sample profile / illustration</span></div>
      <div className="lp-card-body">
        <div className="lp-identity">
          <span className="lp-avatar">KN</span>
          <div><strong>Karim Nassar</strong><small>Junior full-stack developer</small></div>
          <div className="lp-ring">
            <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" className="lp-ring-track" /><circle cx="32" cy="32" r="26" className="lp-ring-value" /></svg>
            <span>3/4</span>
          </div>
        </div>
        <div className="lp-skills">
          <SkillRow label="HTML &amp; CSS" state="Checked" width="100%" delay=".5s" />
          <SkillRow label="JavaScript" state="Checked" width="100%" delay=".7s" />
          <SkillRow label="Git basics" state="Checked" width="100%" delay=".9s" />
          <SkillRow label="SQL basics" state="Up next" width="38%" delay="1.1s" pending />
        </div>
      </div>
    </div>
    <div className="lp-float lp-float-cv" aria-hidden="true"><b>Karim Nassar</b><i /><i /><i className="short" /><i /><i className="short" /></div>
    <div className="lp-float lp-float-status" aria-hidden="true"><span className="status-dot status-interview" /><div><strong>Interview</strong><small>Demo role · Junior Web Developer</small></div></div>
  </div>;
}

/** Where a tool's 3D emblem (CC0 3dicons) sits on a small tile inside the headline. */
function Tile({ names }: { names: string[] }) {
  return <span className="lp-inline" aria-hidden="true">{names.map((name, i) => <i key={name} style={vars({ "--obj": `url(/media/results/${name}.webp)`, "--i": String(i) })} />)}</span>;
}

// True numbers, read from the app's own data when the page is built.
const topics = roadmaps.reduce((sum, roadmap) => sum + topicCount(roadmap), 0).toLocaleString("en");
const tools: { id: string; name: string; href: string; text: string; fact: string }[] = [
  { id: "profile", name: "Profile", href: "/account", text: "Everything about you in one private place, with proof a reviewer checks.", fact: "Degrees, jobs, skills and languages" },
  { id: "jobs", name: "Jobs", href: "/jobs", text: "Live openings sorted by how well they fit you, with the reasons.", fact: `${fieldKeys.length - 1} fields, open to everyone` },
  { id: "learning", name: "Roadmaps", href: "/learning-roadmap", text: `${roleRoadmaps.length} careers and ${skillRoadmaps.length} skills, step by step, with free courses.`, fact: `${topics} topics` },
  { id: "cv", name: "CV", href: "/documents", text: "Rough notes become a clean CV you can edit word by word and print.", fact: "3 styles, one for online forms" },
  { id: "checks", name: "Skill checks", href: "/skill-checks", text: "Five questions, no time limit. Pass, and the skill is Verified everywhere.", fact: "Try again after 24 hours" },
  { id: "portfolio", name: "Portfolio", href: "/documents", text: "The same notes become a one-page website at your own link.", fact: "Public only when you publish" },
  { id: "workshops", name: "Workshops", href: "/workshops", text: "Free hands-on sessions. Certificates carry a code anyone can check.", fact: `${curatedWorkshops.length} workshops` },
  { id: "tracker", name: "Applications", href: "/applications", text: "Follow every application, with notes and dates, so nothing slips.", fact: `${statuses.length} stages in one view` },
  { id: "assistant", name: "AI assistant", href: "/career-assistant", text: "Ask about careers, skills or your CV. It names its sources.", fact: "You choose what it can see" }
];

const wide = (name: string, icon: IconName, view: ReactNode) => ({ name, icon, view });
const phone = (name: string, icon: IconName, view: ReactNode) => ({ name, icon, view, phone: true });
// Each sentence has six screens in the same order of sizes: wide, phone, wide, phone, wide, phone.
const wishes: Wish[] = [
  { id: "job", text: "Find a job that fits me", href: "/jobs", cta: "Find jobs", screens: [
    wide("Matched jobs", "jobs", <DemoJobs />),
    phone("Why it fits", "jobs", <PhoneScreen title="Junior React Developer" note="Cedar Apps · Beirut" chips={[{ text: "Good match", on: true }, { text: "Entry level" }]} rows={[{ title: "React", note: "On your profile", mark: "yes" }, { title: "SQL", note: "Verified", mark: "yes" }, { title: "Docker", note: "Learn it for free", mark: "no" }]} action="Prepare my application" />),
    wide("Applications", "applications", <DemoTracker />),
    phone("What you are looking for", "filter", <PhoneScreen title="What are you looking for?" chips={[{ text: "Software", on: true }, { text: "Data" }, { text: "Design" }, { text: "Health" }, { text: "Lebanon", on: true }, { text: "Remote", on: true }, { text: "Full-time" }, { text: "Internship", on: true }]} rows={[{ title: "Jobs like these move up", note: "Nothing is hidden", mark: "yes" }]} action="Save choices" />),
    wide("Assistant", "assistant", <DemoAssistant />),
    phone("Application agent", "agent", <PhoneScreen title="Your letter is ready" note="Checked sentence by sentence" rows={[{ title: "Written from your profile", mark: "yes" }, { title: "Reviewed", mark: "yes" }, { title: "You approve it", note: "Nothing is sent by itself", mark: "off" }]} action="Approve" />)] },
  { id: "proof", text: "Prove what I already know", href: "/skill-checks", cta: "Take a skill check", screens: [
    wide("Checked profile", "profile", <DemoProfile />),
    phone("A skill check", "checks", <PhoneScreen title="Which join keeps every row from the left table?" note="Question 3 of 5" rows={[{ title: "LEFT JOIN", mark: "on" }, { title: "INNER JOIN", mark: "off" }, { title: "CROSS JOIN", mark: "off" }]} action="Next" />),
    wide("Certificate", "workshops", <DemoWorkshops />),
    phone("Profile strength", "profile", <PhoneScreen ring={80} title="You're getting noticed" rows={[{ title: "Degree reviewed", mark: "yes" }, { title: "SQL verified", mark: "yes" }, { title: "Prove one more skill", mark: "no" }]} />),
    wide("Verified skill", "shield", <DemoChecks />),
    phone("Send proof", "shield", <PhoneScreen title="Send your first proof" note="A photo of a diploma is enough" rows={[{ title: "diploma.jpg", note: "Private until reviewed", mark: "yes" }, { title: "A person decides", note: "AI only helps to read it", mark: "yes" }]} action="Send for review" />)] },
  { id: "cv", text: "Turn my notes into a CV", href: "/documents", cta: "Make my CV", screens: [
    wide("CV", "cv", <DemoCv />),
    phone("Rough notes", "cv", <PhoneScreen title="Your notes" note="Write it the way you'd tell a friend"><p className="lp-notes">frontend intern at cedar apps for a year, built react screens, some node and postgres. finished cs in 2025. want a junior job in beirut or remote</p></PhoneScreen>),
    wide("Portfolio", "portfolio", <DemoPortfolio />),
    phone("CV analysis", "analysis", <PhoneScreen ring={72} title="Your CV and this job" rows={[{ title: "React, SQL, Git", note: "Matched", mark: "yes" }, { title: "Testing", note: "Missing", mark: "no" }]} />),
    wide("Checked profile", "profile", <DemoProfile />),
    phone("Styles", "portfolio", <PhoneScreen title="Pick a style" chips={[{ text: "Modern", on: true }, { text: "Classic" }, { text: "Online forms" }]} rows={[{ title: "Proven skills keep their ✓", mark: "yes" }, { title: "Nothing is invented", mark: "yes" }]} action="Download PDF" />)] },
  { id: "learn", text: "Show me what to learn next", href: "/learning-roadmap", cta: "Pick a roadmap", screens: [
    wide("Roadmap", "roadmap", <DemoLearning />),
    phone("A topic", "roadmap", <PhoneScreen title="SQL joins" note="Backend Developer · step 12" rows={[{ title: "Read the short lesson", mark: "yes" }, { title: "Take a free course", mark: "yes" }, { title: "Build something with it", mark: "off" }]} action="Mark as done" />),
    wide("Assistant", "assistant", <DemoAssistant />),
    phone("Project idea", "projects", <PhoneScreen title="Recipe finder" note="Covers 4 topics you still need" rows={[{ title: "Search and filters", mark: "yes" }, { title: "Save favourites", mark: "on" }, { title: "Publish it", mark: "off" }]} action="Adapt with AI" />),
    wide("Certificate", "workshops", <DemoWorkshops />),
    phone("Careers", "compass", <PhoneScreen title="Careers that fit you" rows={[{ title: "Frontend Developer", note: "Closest to your skills", mark: "yes" }, { title: "QA Engineer", note: "A short step away", mark: "off" }, { title: "Data Analyst", note: "Builds on SQL", mark: "off" }]} />)] }
];

export function PublicHome() {
  return <div className="public-home lp">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <LandingNav />

    <main id="main-content" tabIndex={-1}>
      <section className="lp-hero" aria-labelledby="hero-title">
        <div className="lp-hero-copy">
          <h1 id="hero-title">Build a <Tile names={["jobs", "learning", "cv"]} /> career you can <Tile names={["checks", "profile", "workshops"]} /> stand behind.</h1>
          <p className="lp-lede">Your profile, skill checks, CV and opportunities. One calm place for your next chapter.</p>
          <div className="lp-actions">
            <Link href="/register" className="button primary">Start your journey</Link>
            <Link href="/dashboard" className="button lp-ghost">Sign in</Link>
          </div>
        </div>
        <div className="lp-stage" aria-label="Example documents" role="group">
          <div className="lp-side lp-side-a"><DemoCv /></div><HeroMock /><div className="lp-side lp-side-b"><DemoJobs /></div>
        </div>
      </section>

      <div className="lp-marquee" aria-label="What is inside CareerForge">
        <div className="lp-marquee-track">
          <ul>{marqueeItems.map(item => <li key={item}>{item}</li>)}</ul>
          <ul aria-hidden="true">{marqueeItems.map(item => <li key={item}>{item}</li>)}</ul>
        </div>
      </div>

      <ForgeShowcase />

      <section className="lp-wish" id="features" aria-labelledby="features-title">
        <div className="lp-say lp-reveal">
          <h2 id="features-title">Say what you need next.</h2>
          <p>A job, a proof, a CV or a new skill. It is all in one place, and each part knows about the others.</p>
        </div>
        <ScreenSearch wishes={wishes} />
      </section>

      <section className="lp-section" aria-labelledby="tools-title">
        <div className="lp-section-head lp-center lp-reveal"><h2 id="tools-title">One workspace.<br />Every next step.</h2></div>
        <ul className="lp-tools">{tools.map(tool => <li key={tool.id} className="lp-reveal"><Link href={tool.href}>
          <span className="lp-object" aria-hidden="true" style={vars({ "--obj": `url(/media/results/${tool.id}.webp)` })}><i /></span>
          <h3>{tool.name}</h3><p>{tool.text}</p><small>{tool.fact}</small>
        </Link></li>)}</ul>
        <p className="lp-more"><Link href="/features" className="button lp-ghost">See every feature</Link></p>
      </section>

      <section className="lp-section" id="platform" aria-labelledby="platform-title">
        <div className="lp-section-head lp-reveal">
                    <h2 id="platform-title">Your story, organized.</h2>
          <p>Four steps from a blank page to a profile employers can check.</p>
        </div>
        <Spotlight className="lp-steps">
          {steps.map(step => <article key={step.n} className="lp-step spot-card lp-reveal">
            <p className="lp-step-num">{step.n}</p>
            <span className="lp-step-icon"><Glyph name={step.icon} /></span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </article>)}
        </Spotlight>
      </section>

      <section className="lp-section" id="principles" aria-labelledby="principles-title">
        <div className="lp-principles">
          <div className="lp-principles-head lp-reveal">
                        <h2 id="principles-title">Claims are easy.<br /><span className="lp-gradient">Evidence is better.</span></h2>
          </div>
          <div className="lp-principles-list">
            {principles.map(item => <div key={item.n} className="lp-principle lp-reveal"><span>{item.n}</span><div><h3>{item.title}</h3><p>{item.text}</p></div></div>)}
          </div>
        </div>
      </section>

      <section className="lp-cta" aria-labelledby="cta-title">
        <div className="lp-cta-panel lp-reveal">
                    <h2 id="cta-title">Ready to make it yours?</h2>
          <p>Create a private account and start with your profile. It takes a few minutes.</p>
          <div className="lp-actions"><Link className="button primary" href="/register">Create your account</Link><Link className="button lp-ghost" href="/login">Sign in</Link></div>
          <p className="lp-caption">Free for students. Demo roles are labelled, AI answers are suggestions, and CareerForge never applies for you.</p>
        </div>
      </section>
    </main>

    <footer className="lp-footer"><span>CareerForge · Built for your next chapter.</span><span className="lp-footer-links"><Link href="/features">All features</Link><Link href="/login">Sign in</Link></span></footer>
  </div>;
}
