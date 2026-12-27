import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { LandingNav } from "./landing-nav";
import { ForgeShowcase } from "./forge-showcase";
import type { IconName } from "./app-icons";
import { PhoneScreen } from "./phone-screen";
import { BrandMark } from "./career-visuals";
import { ScreenSearch, type Wish } from "./screen-search";
import { GraduationDemo } from "./home/graduation-demo";
import { LiveJobs } from "./home/live-jobs";
import styles from "./home/home.module.css";
import { DemoAssistant, DemoChecks, DemoCv, DemoJobs, DemoLearning, DemoPortfolio, DemoProfile, DemoTracker, DemoWorkshops } from "./feature-demos";
import { roadmaps, roleRoadmaps, skillRoadmaps, topicCount } from "@/lib/roadmaps/catalog";
import { curatedWorkshops } from "@/data/workshops/curated";
import { fieldKeys } from "@/lib/jobs/fields";
import { careerDemo, graduationDemo } from "@/lib/home-demos";

const vars = (values: Record<string, string>) => values as unknown as CSSProperties;

const jobFields = fieldKeys.length - 1;

const promises = [
  { title: "You press send", text: "The application agent writes a draft from your own facts. You read it, approve it and send it yourself." },
  { title: "Private until you share", text: "Only you see your profile and applications. A document you send for checking is also seen by the reviewer. A public link exists only after you make one, and you can switch it off." },
  { title: "Every badge explains itself", text: "It says how a skill was checked: a test, a reviewed document or a certificate. What you only typed in says so too." },
  { title: "AI suggests, people decide", text: "AI drafts text and helps to read a document. It never gives a badge and never sends anything." }
];

export const questions = [
  { q: "Is it really free?", a: "Yes. Every tool is free and there is no card to enter." },
  { q: "Do I need an account to look for jobs?", a: "No. Search and read every opening without one. An account adds how well a job fits you, saved jobs and help with applying." },
  { q: "Is it only for computer science students?", a: `No. The jobs, CV, portfolio, course planner and application tools work for any subject, and the jobs cover ${jobFields} fields. Career roadmaps, workshops and skill checks are about technology today.` },
  { q: "Where do the jobs come from?", a: "From employers' own public job boards and from job sites that allow it. Each opening names its source and links to the original, where you apply. We do not vet employers, so read an advert with the usual care." },
  { q: "What does “Verified” mean?", a: "That something was checked: you passed a skill check here, or a reviewer looked at the document you sent. The badge says which. It is not an official certification." },
  { q: "Can an employer see my profile?", a: "Only if you create a share link and give it to them. The link shows the parts you chose." }
];

const footer = [
  { title: "Find work", links: [["Search jobs", "/jobs"], ["Applications", "/applications"], ["Application agent", "/application-agent"], ["CV and portfolio", "/documents"], ["CV analysis", "/cv-analysis"]] },
  { title: "Learn", links: [["Roadmaps", "/learning-roadmap"], ["Workshops", "/workshops"], ["Project ideas", "/learning-roadmap/projects"], ["Skill checks", "/skill-checks"]] },
  { title: "Plan", links: [["Career analysis", "/career-analysis"], ["Academic planner", "/academic-planner"], ["Graduation simulator", "/graduation-simulator"], ["AI assistant", "/career-assistant"]] },
  { title: "CareerForge", links: [["Create account", "/register"], ["Sign in", "/login"], ["All features", "/features"]] }
] as const;

function SkillRow({ label, state, width, delay, pending = false }: { label: string; state: string; width: string; delay: string; pending?: boolean }) {
  return <div className={`lp-skill ${pending ? "is-pending" : "is-done"}`}>
    <div className="lp-skill-top"><span>{label}</span><span>{state}</span></div>
    <div className="lp-bar"><i style={vars({ "--w": width, "--d": delay })} /></div>
  </div>;
}

function HeroMock() {
  return <div className="lp-mock" role="img" aria-label="Illustration of a sample CareerForge profile: three of four skills proven, a CV preview and an application that reached the interview.">
    <div className="lp-mock-glow" aria-hidden="true" />
    <div className="lp-card lp-card-main" aria-hidden="true">
      <div className="lp-card-bar"><span className="lp-dots"><i /><i /><i /></span><span>Example profile</span></div>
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
          <SkillRow label="React" state="Skill check passed" width="100%" delay=".5s" />
          <SkillRow label="SQL" state="Skill check passed" width="100%" delay=".7s" />
          <SkillRow label="BS Computer Science" state="Diploma reviewed" width="100%" delay=".9s" />
          <SkillRow label="Docker" state="Learn next" width="38%" delay="1.1s" pending />
        </div>
      </div>
    </div>
    <div className="lp-float lp-float-cv" aria-hidden="true"><b>Karim Nassar</b><i /><i /><i className="short" /><i /><i className="short" /></div>
    <div className="lp-float lp-float-status" aria-hidden="true"><span className="status-dot status-interview" /><div><strong>Interview</strong><small>Example · Junior Web Developer</small></div></div>
  </div>;
}

/** Where a tool's 3D emblem (CC0 3dicons) sits on a small tile inside the headline. */
function Tile({ names }: { names: string[] }) {
  return <span className="lp-inline" aria-hidden="true">{names.map((name, i) => <i key={name} style={vars({ "--obj": `url(/media/results/${name}.webp)`, "--i": String(i) })} />)}</span>;
}

// True numbers, read from the app's own data when the page is built.
const topics = roadmaps.reduce((sum, roadmap) => sum + topicCount(roadmap), 0).toLocaleString("en");
const tools = [
  { id: "checks", name: "Skill checks", href: "/skill-checks", text: "Five questions on React or SQL, with no clock. Pass and the skill is Verified." },
  { id: "cv", name: "CV", href: "/documents", text: "Rough notes become a clean CV you can edit word by word." },
  { id: "jobs", name: "Application agent", href: "/application-agent", text: "A letter for one job, checked against your own facts." },
  { id: "learning", name: "Roadmaps", href: "/learning-roadmap", text: `${roleRoadmaps.length} careers and ${skillRoadmaps.length} skills in ${topics} topics, with free courses.` },
  { id: "workshops", name: "Workshops", href: "/workshops", text: `${curatedWorkshops.length} free hands-on sessions to build something real.` },
  { id: "portfolio", name: "Portfolio", href: "/documents", text: "A one-page website at your own link, once you publish it." },
  { id: "tracker", name: "Applications", href: "/applications", text: "Every role you applied for, and who tends to reply." },
  { id: "profile", name: "Profile", href: "/account", text: "Degrees, jobs, skills and languages, with proof attached." },
  { id: "assistant", name: "AI assistant", href: "/career-assistant", text: "Ask about careers or your CV. It names its sources." }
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

export function PublicHome({ open }: { /** Real openings right now; null when the number is not known. */ open: number | null }) {
  const graduation = graduationDemo(new Date()), career = careerDemo();
  return <div className="public-home lp">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <LandingNav />

    <main id="main-content" tabIndex={-1}>
      <section className="lp-hero" aria-labelledby="hero-title">
        <div className="lp-hero-copy">
          <h1 id="hero-title">Prove your <Tile names={["checks", "profile", "workshops"]} /> skills. Find the <Tile names={["jobs", "learning", "cv"]} /> job that fits.</h1>
          <p className="lp-lede">The free career workspace for students and new graduates. Check what you know, turn it into a CV and see which real jobs fit you, and why.</p>
          <div className="lp-actions">
            <Link href="/register" className="button primary">Create a free account</Link>
            <Link href="/jobs" className="button lp-ghost">Browse jobs first</Link>
          </div>
        </div>
        <div className="lp-stage" aria-label="Example documents" role="group">
          <div className="lp-side lp-side-a"><DemoCv /></div><HeroMock /><div className="lp-side lp-side-b"><DemoJobs /></div>
        </div>
      </section>

      <LiveJobs open={open} fields={jobFields} />

      <section className={styles.section} aria-labelledby="proof-title">
        <h2 id="proof-title" className={styles.title}><b>Claims are easy.</b> Evidence is better.</h2>
        <p className={styles.lead}>Every CV in the pile says the same words. Yours can show which of them are true.</p>
        <div className={`${styles.compare} lp-reveal`}>
          <article className={styles.plain}><h3>A usual CV</h3><ul><li>React</li><li>SQL</li><li>BS Computer Science</li></ul><p>An employer has to take your word for it.</p></article>
          <article className={styles.proven}><h3>The same person on CareerForge</h3><ul>
            {[["React", "Passed a skill check"], ["SQL", "Passed a skill check"], ["BS Computer Science", "Diploma reviewed"]].map(([name, how]) => <li key={name}>{name}<span>{how}<i aria-hidden="true">✓</i></span></li>)}
          </ul><p>One link shows an employer what was checked, and how.</p></article>
        </div>
      </section>

      <div id="how" className={styles.how}><ForgeShowcase /></div>

      <section className="lp-wish" id="features" aria-labelledby="features-title">
        <div className="lp-say lp-reveal">
          <h2 id="features-title">Say what you need next.</h2>
          <p>A job, a proof, a CV or a new skill. It is all in one place, and each part knows about the others.</p>
        </div>
        <ScreenSearch wishes={wishes} />
      </section>

      <section className={styles.section} aria-labelledby="answers-title">
        <h2 id="answers-title" className={styles.title}><b>Three hard questions, worked out for you.</b></h2>
        <div className={styles.answers}>
          <article className={`${styles.answer} ${styles.try}`}>
            <div><h3>What if I fail this course?</h3><p>The graduation simulator follows every course that depends on it and names the term you would finish. Try it on this example plan.</p><Link className={styles.link} href="/graduation-simulator">Try it with your own courses</Link></div>
            <GraduationDemo demo={graduation} />
          </article>
          <article className={styles.answer}>
            <h3>Which career am I closest to?</h3><p>Your skills are compared with {roleRoadmaps.length} careers, topic by topic.</p>
            <ul className={styles.rows}>
              {career.have.map(topic => <li key={topic.title}><i aria-hidden="true">✓</i>{topic.title}<small>{topic.proven ? "Proven" : "On your profile"}</small></li>)}
              {career.missing.slice(0, 2).map(topic => <li key={topic} data-missing><i aria-hidden="true" />{topic}<small>Learn next</small></li>)}
            </ul>
            <p className={styles.sample}>Example student, {career.title}: {career.done} of {career.total} key topics.</p>
            <Link className={styles.link} href="/career-analysis">See your careers</Link>
          </article>
          <article className={styles.answer}>
            <h3>Why does this job fit me?</h3><p>Each match comes with its reasons, and with what is still missing.</p>
            <div className={styles.match}><b>Junior React Developer</b><span>Good match</span>
              <ul>{["You proved React", "You know Git", "Entry level", "Close to home"].map(reason => <li key={reason}><i aria-hidden="true">✓</i>{reason}</li>)}</ul>
              <p>Still missing</p>
              <ul>{["Docker", "Testing"].map(gap => <li key={gap} data-missing>{gap}</li>)}</ul>
            </div>
            <p className={styles.sample}>Example student and job. Each missing skill leads to a free lesson.</p>
            <Link className={styles.link} href="/jobs">Find your matches</Link>
          </article>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="tools-title">
        <div className={styles.toolsHead}><h2 id="tools-title" className={styles.title}><b>One workspace.</b> Every next step.</h2><Link className={styles.link} href="/features">See every feature</Link></div>
        <ul className={styles.tools}>{tools.map(tool => <li key={tool.id}><Link href={tool.href} prefetch={false}>
          <span className="lp-object" aria-hidden="true" style={vars({ "--obj": `url(/media/results/${tool.id}.webp)` })}><i /></span>
          <div><h3>{tool.name}</h3><p>{tool.text}</p></div>
        </Link></li>)}</ul>
      </section>

      <section className={`${styles.section} ${styles.split}`} aria-labelledby="promises-title">
        <h2 id="promises-title" className={styles.title}><b>You stay in charge.</b></h2>
        <dl className={styles.promises}>{promises.map(item => <div key={item.title}><dt>{item.title}</dt><dd>{item.text}</dd></div>)}</dl>
      </section>

      <section className={`${styles.section} ${styles.split}`} id="questions" aria-labelledby="questions-title">
        <h2 id="questions-title" className={styles.title}><b>Good questions.</b></h2>
        <div className={styles.faq}>{questions.map(item => <details key={item.q} name="questions"><summary>{item.q}</summary><p>{item.a}</p></details>)}</div>
      </section>

      <section className={styles.section} aria-labelledby="cta-title">
        <div className={styles.cta}>
          <h2 id="cta-title">Show them what you can do.</h2>
          <p>Start with your CV. It fills in your profile, and you approve every line.</p>
          <div className={styles.ctaActions}><Link href="/register">Create your free account</Link><Link href="/jobs">Look at jobs</Link></div>
        </div>
      </section>
    </main>

    <footer className={styles.footer}>
      <div className={styles.footerTop}>
        <div><Link href="/" className="brand lp-brand" aria-label="CareerForge home"><BrandMark /><span>CareerForge<i>.</i></span></Link><p>Prove your skills. Find the job that fits.</p></div>
        {footer.map(column => <nav key={column.title} aria-label={column.title}><h2>{column.title}</h2><ul>{column.links.map(([label, href]) => <li key={label}><Link href={href} prefetch={false}>{label}</Link></li>)}</ul></nav>)}
      </div>
      <p className={styles.footerEnd}>People, companies and documents in the examples are invented. Job openings are real and belong to the employers and sites named on each one.</p>
    </footer>
  </div>;
}
