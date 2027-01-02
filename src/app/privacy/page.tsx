import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppIcon, type IconName } from "@/components/app-icons";
import { BrandMark } from "@/components/career-visuals";
import { SiteFooter } from "@/components/home/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { contactEmail } from "@/lib/contact";
import styles from "./privacy.module.css";

export const metadata: Metadata = {
  title: "Privacy | CareerForge",
  description: "What CareerForge keeps about you, who can see it, what goes to the AI service and how to remove it.",
  alternates: { canonical: "/privacy" }
};

// Every sentence here describes what the code does today. Change the page together with the code: docs/PRIVACY.md lists the proof.
const updated = "2 January 2027";

const short: { icon: IconName; title: string; text: string }[] = [
  { icon: "account", title: "Private from the start", text: "Your profile, plans, chats and applications are visible to you alone until you share something yourself." },
  { icon: "spark", title: "AI only when you ask", text: "Your text goes to the AI service when you use an AI tool. The one exception: a reviewer may let it read proof or an interview you sent for review." },
  { icon: "close", title: "No ads, no selling", text: "There is no advertising and no tracking for other companies. Your data is not sold or given to employers." },
  { icon: "trash", title: "Yours to remove", text: "Delete single items, or your whole account with everything in it, at any time." }
];

const kept: { what: string; detail: string; who: string; time: string }[] = [
  { what: "Account", detail: "Email address and password. The password is stored only in scrambled form, which nobody can read back.", who: "You", time: "Until the account is deleted" },
  { what: "Profile", detail: "Name, headline, location, skills, work, education, languages.", who: "You. A reviewer sees the one record you ask to have checked, with your name", time: "Until you change or remove it" },
  { what: "Proof files and links", detail: "Certificates and diplomas you upload, and the text and digital fingerprint taken from them.", who: "You and CareerForge reviewers", time: "Until the account is deleted" },
  { what: "Skill checks and interviews", detail: "Results, and for project interviews your written answers.", who: "You. Reviewers see interview answers", time: "Until the account is deleted" },
  { what: "Jobs and applications", detail: "Saved jobs, jobs you added yourself, their status with dates, how you applied, CVs and letters the agent prepared, and what you sent to practice employers.", who: "You. Jobs you add are not shown to other students or administrators", time: "Until you remove them. The dated history stays until the account is deleted" },
  { what: "Learning and courses", detail: "Roadmap progress, saved workshops, your course plan and grades.", who: "You. A workshop trainer sees who enrolled", time: "Until you remove them or the account is deleted" },
  { what: "Assistant chats", detail: "Your questions and the answers.", who: "You", time: "Until you delete them" },
  { what: "AI answers", detail: "The suggestion the AI returned, so the same text is not sent twice.", who: "Nobody else", time: "30 days, then removed the next time you use an AI tool" },
  { what: "Fault reports", detail: "When a signed-in page fails or is slow: the page address and the kind of fault. Never what you typed.", who: "CareerForge administrators, as totals", time: "Until the account is deleted" }
];

const helpers: { name: string; job: string; gets: string; where: string }[] = [
  { name: "Supabase", job: "Database, sign-in, files and account emails", gets: "Everything in the list above", where: "Frankfurt, Germany" },
  { name: "Vercel", job: "Runs the website", gets: "Each page request, including your internet address", where: "Frankfurt, with entry points near you" },
  { name: "OpenRouter", job: "Passes text to a DeepSeek AI model", gets: "Only what an AI tool sends", where: "United States and the hosts it uses" },
  { name: "Have I Been Pwned", job: "Tells us if a new password is in a known leak", gets: "Five characters of a scrambled password. Never the password or your email", where: "Worldwide" },
  { name: "Coursera and GitHub", job: "Confirm a certificate link or read a public project", gets: "The link you gave us", where: "United States" }
];

const contents = [["keep", "What we keep"], ["ai", "What the AI gets"], ["proof", "Proof you upload"], ["share", "What others can see"], ["helpers", "Services we use"], ["device", "On your device"], ["choices", "Your choices"]] as const;

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-title`} className={styles.part}><h2 id={`${id}-title`}>{title}</h2>{children}</section>;
}

export default function PrivacyPage() {
  return <div className={styles.page}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="account-header">
      <Link className="brand" href="/"><BrandMark />CareerForge.</Link>
      <div className="account-header-actions"><ThemeToggle /><Link className="text-button" href="/">Back to home</Link></div>
    </header>

    <main id="main-content" tabIndex={-1} className={styles.main}>
      <div className={styles.hero}>
        <h1>Your data, in plain words.</h1>
        <p>What CareerForge keeps about you, who can see it, and how to remove it. CareerForge is a free university project, not a company.</p>
        <small>Last changed on {updated}</small>
      </div>

      <ul className={styles.short} aria-label="The short version">{short.map(item => <li key={item.title}>
        <span><AppIcon name={item.icon} size={24} /></span><h2>{item.title}</h2><p>{item.text}</p>
      </li>)}</ul>

      <div className={styles.columns}>
        <nav className={styles.contents} aria-label="On this page"><ul>{contents.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}{contactEmail && <li><a href="#contact">Contact</a></li>}</ul></nav>

        <div className={styles.text}>
          <Part id="keep" title="What we keep">
            <p>Only what the tools need. An account needs an email address and a password; everything else is up to you.</p>
            <dl className={styles.kept}>{kept.map(row => <div key={row.what}>
              <dt>{row.what}<p>{row.detail}</p></dt>
              <dd><b>Who sees it</b>{row.who}.</dd>
              <dd><b>How long</b>{row.time}.</dd>
            </div>)}</dl>
            <p>Reviewers and administrators are the people who run CareerForge. For repairs, they can also reach the database itself.</p>
          </Part>

          <Part id="ai" title="What the AI gets">
            <p>AI tools send text to OpenRouter, a service in the United States, which passes it to a DeepSeek model. We ask OpenRouter to use only hosts that do not store or train on the data. That is their promise, and we cannot check it ourselves.</p>
            <ul>
              <li><b>CV reading:</b> the text of your CV, after you agree. The file itself is not kept.</li>
              <li><b>Assistant and guide robot:</b> the messages of that chat, the name and help text of the page you have open, and the parts of your profile you allow under the message box. Questions about the site itself are answered without AI.</li>
              <li><b>Letters, CV writing and explanations:</b> the job or career, and the profile facts needed for it.</li>
              <li><b>Add a job:</b> the text of the job you paste. Pictures are read by CareerForge itself and are not kept; the text in them goes to the AI.</li>
              <li><b>Project interviews:</b> code from the public project you linked, and your answers.</li>
            </ul>
            <p>Please leave out ID numbers, health details and other people&apos;s private information. No AI tool needs them. The AI never gives a badge and never sends an application.</p>
          </Part>

          <Part id="proof" title="Proof you upload">
            <p>Certificates and diplomas are kept in private storage. Only you and CareerForge reviewers can open them.</p>
            <ul>
              <li>We compare a file with proof from other accounts to find copies. If one matches, the reviewer sees both.</li>
              <li>The reviewer may let the AI service read a file: the picture of a photo, or the text of a PDF. The AI gives notes and the reviewer decides.</li>
              <li>A file you have sent stays with its review. It is removed when you delete your account.</li>
            </ul>
            <p>You can cover anything the proof does not need, such as an ID number or a date of birth, before you upload it.</p>
          </Part>

          <Part id="share" title="What others can see">
            <p>Nothing, until you turn it on. Each of these has its own link, and search engines are asked not to list them.</p>
            <ul>
              <li><b>Checked facts page:</b> your name, headline and confirmed facts. Never your files or email.</li>
              <li><b>Portfolio:</b> exactly what you put in it and published.</li>
              <li><b>Workshop certificate:</b> anyone with its link or QR code sees the workshop, the date and, if you agreed, your name.</li>
            </ul>
            <p>You can switch off a checked facts page or a portfolio at any time. We cannot take back a copy someone already saved.</p>
          </Part>

          <Part id="helpers" title="Services we use">
            <dl className={styles.kept}>{helpers.map(row => <div key={row.name}>
              <dt>{row.name}<p>{row.job}</p></dt>
              <dd><b>What it gets</b>{row.gets}.</dd>
              <dd><b>Where</b>{row.where}.</dd>
            </div>)}</dl>
            <p>When you open a job, course or workshop on another site, that site has its own rules.</p>
          </Part>

          <Part id="device" title="On your device">
            <p>We use one kind of cookie, and only to keep you signed in. Your browser also remembers small choices, such as the dark or light theme and answers in an unfinished skill check. They stay on your device.</p>
          </Part>

          <Part id="choices" title="Your choices">
            <ul>
              <li><b>Correct:</b> change anything in <Link href="/account">your profile</Link>.</li>
              <li><b>Delete:</b> remove chats, work and education records, and saved applications where you see them.</li>
              <li><b>Take a copy:</b> <Link href="/account/data">download everything</Link> we keep about you in one file, with your proof files.</li>
              <li><b>Delete everything:</b> <Link href="/account/delete">delete your account</Link>. Your records, files and shared links are removed right away.</li>
              <li><b>Stop sharing:</b> switch off <Link href="/account/verification">your checked facts page</Link> or your portfolio.</li>
            </ul>
            <p>We cannot take back copies other people saved. The services above keep their own technical logs for a limited time.</p>
          </Part>

          {contactEmail && <Part id="contact" title="Contact">
            <p>Questions about your data, or a request to see or delete it: <a href={`mailto:${contactEmail}`}>{contactEmail}</a>. Write from the address of your account, so we know it is you.</p>
          </Part>}
        </div>
      </div>
    </main>
    <SiteFooter />
  </div>;
}
