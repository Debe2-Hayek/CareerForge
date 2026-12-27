// The screens of the homepage strip: what CareerForge gives you, drawn large. Each one shows something the product really
// does, for one invented person. Decorative: the strip is hidden from screen readers and its buttons say the same.
import { AppIcon, InlineIcon } from "@/components/app-icons";
import type { CSSProperties, ReactNode } from "react";
import { PhoneScreen } from "../phone-screen";
import type { Wish } from "../screen-search";
import type { IconName } from "../app-icons";
import s from "./result-screens.module.css";

const ring = (value: number, small = false) => <span className={s.ring} data-small={small || undefined} style={{ "--p": value } as CSSProperties}><b>{value}</b></span>;
const Tick = () => <i className={s.tick}><AppIcon name="check" size="1em" /></i>;

/** A wide app window that rises from the bottom of its tile. */
function Window({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <div className={s.window}><div className={s.head}><b>{title}</b>{aside && <span>{aside}</span>}</div>{children}</div>;
}

function Matches() {
  return <Window title="Jobs that fit you" aside="Best match first"><ul className={s.jobs}>
    {([[86, "Junior React Developer", "Cedar Apps · Beirut", ["React proven", "Entry level"], "Docker"], [74, "Frontend Engineer", "Atlas Pay · Remote", ["React proven", "Remote"], "Testing"], [68, "Full-Stack Intern", "Souk Lab · Beirut", ["SQL proven", "Internship"], "AWS"]] as const).map(([fit, title, place, why, gap]) =>
      <li key={title}>{ring(fit)}<div><b>{title}</b><small>{place}</small><p>{why.map(text => <em key={text}><Tick />{text}</em>)}<em data-gap>{gap}</em></p></div></li>)}
  </ul></Window>;
}
function Letter() {
  return <Window title="Cover letter" aside={<mark>Every sentence checked</mark>}><div className={s.letter}>
    <p>Dear Cedar Apps team,</p>
    <p><mark>For a year I built React screens for an online shop</mark>, and <mark>I passed a React check in November</mark>. Your Beirut team ships the kind of product I want to work on.</p>
    <p><mark>I finished computer science in 2025</mark> and can start in January.</p>
    <ul><li><Tick />3 facts from your profile</li><li><Tick />Nothing invented</li></ul>
  </div></Window>;
}
function Board() {
  return <Window title="Your applications" aside="6 roles"><div className={s.board}>
    {([["Saved", ["Frontend Engineer", "Web Developer"]], ["Applied", ["Junior React Developer", "UI Developer"]], ["Interview", ["Full-Stack Intern"]], ["Offer", ["Support Engineer"]]] as const).map(([name, cards]) =>
      <div key={name} data-now={name === "Interview" || undefined}><p>{name}<small>{cards.length}</small></p>{cards.map(card => <span key={card}>{card}{name === "Interview" && <small>Thursday, 10:00</small>}</span>)}</div>)}
  </div></Window>;
}
function Profile() {
  return <Window title="careerforge.app/v/karim-nassar" aside={<mark>4 facts checked</mark>}><div className={s.person}><i>KN</i><div><b>Karim Nassar</b><small>Junior Full-Stack Developer · Beirut</small></div></div>
    <ul className={s.facts}>{[["React", "Passed a skill check"], ["BS Computer Science", "Diploma reviewed"], ["English C1", "Test report reviewed"], ["Containers in practice", "Certificate, 88 of 100"]].map(([what, how]) => <li key={what}><Tick /><b>{what}</b><small>{how}</small></li>)}</ul></Window>;
}
function Certificate() {
  return <div className={s.certificate}><small>Certificate of completion</small><b>Karim Nassar</b><p>completed <strong>Containers in practice</strong><br />with a score of 88 out of 100</p><span><i />Scan the code, and anyone can check it</span></div>;
}
function Interview() {
  return <Window title="Souk Finder, your own code" aside="Question 2 of 4"><div className={s.code}>
    <pre>{"app.get(\"/shops\", async (req, res) => {\n  const near = await db.query(\n    \"select * from shops where city = $1\",\n    [req.query.city]);\n  res.json(near.rows);\n});"}</pre>
    <p>Why did you use <code>$1</code> instead of joining the text together?</p><span>So a visitor cannot slip their own SQL into it</span>
  </div></Window>;
}
function NotesToCv() {
  return <div className={s.notes}><div><small>Your notes</small><p>frontend intern at cedar apps for a year, built react screens, some node + postgres. finished cs in 2025. want a junior job in beirut</p></div>
    <article><b>Karim Nassar</b><small>Junior Full-Stack Developer · Beirut</small><h4>Experience</h4><strong>Frontend Intern, Cedar Apps</strong><p>Built React screens and Node.js APIs with PostgreSQL.</p><h4>Education</h4><strong>BS Computer Science, 2025</strong><h4>Skills</h4><p>React <InlineIcon name="check" /> · SQL <InlineIcon name="check" /> · Node.js · Git</p></article></div>;
}
function Fit() {
  return <Window title="Your CV and this job" aside="Junior React Developer"><div className={s.fit}>{ring(72)}<div>{([["Skills", 80], ["Experience", 60], ["Education", 100]] as const).map(([name, value]) => <p key={name}><span>{name}</span><i style={{ "--w": `${value}%` } as CSSProperties} /></p>)}</div></div>
    <ul className={s.next}><li><b>Prove SQL</b><small>You list it, the job needs it</small><em>+8</em></li><li><b>Learn testing basics</b><small>Free lesson, about an hour</small><em>+6</em></li></ul></Window>;
}
function Website() {
  return <div className={s.site}><nav><b>KN</b><span>About</span><span>Work</span><span>Skills</span><span>Contact</span></nav><h4>I build web apps that feel quick.</h4><p>Karim Nassar, full-stack developer in Beirut</p><div><span>Souk Finder<small>React, PostgreSQL</small></span><span>Bus Times<small>TypeScript, maps</small></span></div></div>;
}
function Road() {
  return <Window title="Frontend Developer" aside="19 of 38 topics"><ol className={s.road}>{([["HTML and CSS", "done"], ["JavaScript", "done"], ["React", "done"], ["Testing", "now"], ["Accessibility", ""], ["Performance", ""], ["Deployment", ""]] as const).map(([name, state]) => <li key={name} data-state={state || undefined}><i>{state === "done" && <AppIcon name="check" size="1em" />}</i>{name}{state === "now" && <small>Free course, 6 h</small>}</li>)}</ol></Window>;
}
function Terms() {
  return <Window title="When will you graduate?" aside="If you fail CS201"><div className={s.terms}><p><strong>Spring 2028</strong><small>1 term later than planned</small></p>
    <ol>{([["Spring", ["CS201", "CS330"]], ["Fall", ["CS201 again"]], ["Spring", ["CS320"]], ["Fall", ["CS499"]]] as const).map(([term, courses], index) => <li key={index}><small>{term}</small>{courses.map(course => <span key={course} data-again={course.endsWith("again") || undefined}>{course}</span>)}</li>)}</ol></div></Window>;
}
function Project() {
  return <Window title="Recipe finder" aside={<mark>Covers 4 of your gaps</mark>}><ul className={s.tasks}>{([["Search recipes from a public API", "Fetching data", true], ["Filter by what is in your fridge", "State", true], ["Write five tests", "Testing", false], ["Put it online", "Deployment", false]] as const).map(([task, teaches, done]) => <li key={task} data-done={done || undefined}><i>{done && <AppIcon name="check" size="1em" />}</i><b>{task}</b><small>{teaches}</small></li>)}</ul></Window>;
}

const wide = (name: string, icon: IconName, view: ReactNode) => ({ name, icon, view });
const phone = (name: string, icon: IconName, view: ReactNode) => ({ name, icon, view, phone: true });
// Each sentence has six screens in the same order of sizes: wide, phone, wide, phone, wide, phone.
export const wishes: Wish[] = [
  { id: "job", text: "Find a job that fits me", href: "/jobs", cta: "Find jobs", screens: [
    wide("Matched jobs", "jobs", <Matches />),
    phone("What you are looking for", "filter", <PhoneScreen title="What are you looking for?" chips={[{ text: "Software", on: true }, { text: "Data" }, { text: "Design" }, { text: "Health" }, { text: "Lebanon", on: true }, { text: "Remote", on: true }, { text: "Full-time" }, { text: "Internship", on: true }]} rows={[{ title: "Jobs like these move up", note: "Nothing is hidden", mark: "yes" }]} action="Save choices" />),
    wide("Cover letter", "agent", <Letter />),
    phone("Why it fits", "jobs", <PhoneScreen ring={86} title="Junior React Developer" note="Cedar Apps · Beirut" rows={[{ title: "React", note: "Proven", mark: "yes" }, { title: "Entry level", note: "Suits a new graduate", mark: "yes" }, { title: "Docker", note: "Free lesson", mark: "no" }]} />),
    wide("Applications", "applications", <Board />),
    phone("Who replies", "outcomes", <PhoneScreen ring={25} title="1 in 4 replied" note="From 12 applications" rows={[{ title: "Follow up with Atlas Pay", note: "Applied 9 days ago", mark: "on" }, { title: "Small companies reply more", note: "3 of 5 replied", mark: "yes" }]} />)] },
  { id: "proof", text: "Prove what I already know", href: "/skill-checks", cta: "Take a skill check", screens: [
    wide("Checked profile", "profile", <Profile />),
    phone("A skill check", "checks", <PhoneScreen title="Which join keeps every row from the left table?" note="Question 3 of 5" rows={[{ title: "LEFT JOIN", mark: "on" }, { title: "INNER JOIN", mark: "off" }, { title: "CROSS JOIN", mark: "off" }]} action="Next" />),
    wide("Certificate", "workshops", <Certificate />),
    phone("Verified", "shield", <PhoneScreen ring={100} title="SQL is Verified" note="5 of 5 correct" rows={[{ title: "On your profile", mark: "yes" }, { title: "On your CV", mark: "yes" }, { title: "In your job matches", mark: "yes" }]} />),
    wide("Project interview", "projects", <Interview />),
    phone("Send proof", "shield", <PhoneScreen title="Send your first proof" note="A photo of a diploma is enough" rows={[{ title: "diploma.jpg", note: "Private until reviewed", mark: "yes" }, { title: "A person decides", note: "AI only helps to read it", mark: "yes" }]} action="Send for review" />)] },
  { id: "cv", text: "Turn my notes into a CV", href: "/documents", cta: "Make my CV", screens: [
    wide("CV", "cv", <NotesToCv />),
    phone("Styles", "portfolio", <PhoneScreen title="Pick a style" chips={[{ text: "Modern", on: true }, { text: "Classic" }, { text: "Online forms" }]} rows={[{ title: "Proven skills stay marked", mark: "yes" }, { title: "Edit every word", mark: "yes" }, { title: "Nothing is invented", mark: "yes" }]} action="Download PDF" />),
    wide("Portfolio", "portfolio", <Website />),
    phone("Publish", "share", <PhoneScreen title="Your website is live" note="careerforge.app/u/karim-nassar" rows={[{ title: "Anyone with the link", note: "Can open it", mark: "yes" }, { title: "Switch it off", note: "Whenever you like", mark: "off" }]} action="Copy the link" />),
    wide("CV analysis", "analysis", <Fit />),
    phone("From an old CV", "cv", <PhoneScreen title="We read your old CV" note="You approve each line" rows={[{ title: "Frontend Intern", note: "Cedar Apps, 2024 to 2025", mark: "yes" }, { title: "BS Computer Science", note: "2025", mark: "yes" }, { title: "Docker", note: "Not sure? Leave it out", mark: "off" }]} action="Add to my profile" />)] },
  { id: "learn", text: "Show me what to learn next", href: "/learning-roadmap", cta: "Pick a roadmap", screens: [
    wide("Roadmap", "roadmap", <Road />),
    phone("Careers", "compass", <PhoneScreen title="Careers close to you" rows={[{ title: "Frontend Developer", note: "Closest to your skills", mark: "yes" }, { title: "QA Engineer", note: "A short step away", mark: "off" }, { title: "Data Analyst", note: "Builds on SQL", mark: "off" }]} action="Compare" />),
    wide("Project idea", "projects", <Project />),
    phone("A topic", "roadmap", <PhoneScreen title="SQL joins" note="Backend Developer" rows={[{ title: "Read the short lesson", mark: "yes" }, { title: "Take a free course", mark: "yes" }, { title: "Build something with it", mark: "off" }]} action="Mark as done" />),
    wide("Graduation simulator", "simulator", <Terms />),
    phone("Course planner", "courses", <PhoneScreen ring={64} title="77 of 120 credits" note="Take these first" rows={[{ title: "Database Systems", note: "Opens 2 more courses", mark: "on" }, { title: "Software Engineering", note: "Teaches Git, testing", mark: "off" }]} />)] }
];
