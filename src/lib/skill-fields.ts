import { canonicalSkill, sameSkill } from "./skill-match";

/**
 * Which skills belong to one kind of computing work. An advert rarely names them all: a frontend job that asks for
 * React means CSS too. Used to decide what stays on a CV for a job, and to see that a person is close to a job.
 */
const FIELDS: { title: RegExp; skills: string[] }[] = [
  { title: /\bfront[- ]?end\b|\bfull[- ]?stack\b|\bweb\b|\bui developer\b/i, skills: ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Vue.js", "Angular", "Svelte", "Tailwind CSS", "Bootstrap", "Sass", "jQuery", "Redux", "Git", "Responsive Design", "Accessibility"] },
  { title: /\bback[- ]?end\b|\bfull[- ]?stack\b|\bapi\b/i, skills: ["Node.js", "Express", "Python", "Django", "Flask", "FastAPI", "Java", "Spring Boot", "C#", ".NET", "PHP", "Laravel", "Go", "Ruby", "Ruby on Rails", "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis", "REST APIs", "GraphQL", "Docker", "Git"] },
  { title: /\bsoftware\b|\bprogrammer\b/i, skills: ["Python", "Java", "C", "C++", "C#", "JavaScript", "TypeScript", "SQL", "Git", "Linux", "Data Structures", "Algorithms", "REST APIs", "Docker"] },
  { title: /\bmobile\b|\bandroid\b|\bios\b/i, skills: ["Kotlin", "Java", "Swift", "Flutter", "Dart", "React Native", "Firebase", "Android", "iOS", "SQLite", "Git"] },
  { title: /\bdata\b|\banalytics\b|\bbusiness intelligence\b|\bBI\b/i, skills: ["Python", "SQL", "R", "Pandas", "NumPy", "Excel", "Power BI", "Tableau", "Statistics", "Data Analysis", "Data Visualization", "PostgreSQL", "MySQL", "Spark", "Airflow", "ETL"] },
  { title: /\bmachine learning\b|\bartificial intelligence\b|\b(ai|ml|nlp)\b/i, skills: ["Python", "Machine Learning", "Deep Learning", "PyTorch", "TensorFlow", "scikit-learn", "Pandas", "NumPy", "Statistics", "NLP", "Computer Vision", "SQL"] },
  { title: /\bcloud\b|\bdev ?ops\b|\bsre\b|\bsite reliability\b|\bplatform engineer/i, skills: ["AWS", "Azure", "GCP", "Docker", "Kubernetes", "Terraform", "Ansible", "Linux", "Bash", "CI/CD", "Jenkins", "GitHub Actions", "Git", "Python", "Networking"] },
  { title: /\bcyber\b|\bsecurity\b|\bpenetration\b|\bsoc analyst\b/i, skills: ["Cybersecurity", "Networking", "Linux", "Wireshark", "Nmap", "Burp Suite", "Metasploit", "Bash", "Python", "Cryptography", "SIEM", "Splunk", "Kali Linux"] },
  { title: /\bsystem ?s?[- ]?admin|\bnetwork\b|\bit support\b|\bhelp ?desk\b|\binfrastructure\b/i, skills: ["Linux", "Windows Server", "Networking", "Active Directory", "Bash", "PowerShell", "VMware", "Cisco", "Azure", "Wireshark", "TCP/IP"] },
  { title: /\bqa\b|\btest(er|ing|s)?\b|\bquality assurance\b/i, skills: ["Selenium", "Cypress", "Playwright", "Postman", "JUnit", "Testing", "Jira", "SQL", "Git", "Java", "Python", "JavaScript"] },
  { title: /\b(ui|ux)\b|\bproduct designer\b|\bweb designer\b/i, skills: ["Figma", "Adobe XD", "UI/UX", "Sketch", "Photoshop", "Illustrator", "Prototyping", "Wireframing", "User Research", "HTML", "CSS"] },
  { title: /\bgame\b|\bunity\b/i, skills: ["Unity", "C#", "C++", "Unreal Engine", "Blender", "Git"] }
];
/** Used in nearly every kind of work, so they say nothing about the kind. */
export const EVERYWHERE = ["Git", "Python", "SQL", "Docker", "Linux", "Java", "REST APIs", "CI/CD"];
const has = (list: readonly string[], skill: string) => list.some(name => sameSkill(name, skill));

/** True when the title names computing work, whatever else the advert says. */
export const isComputing = (title: string) => FIELDS.some(field => field.title.test(title)) || /\b(developer|it|informatics|computer)\b|systemadmin/i.test(title);

/** The skills that belong to this job even when it does not name them: by its title, or because it asks for two or more of the field. */
export function fieldSkills(title: string, asked: readonly string[]): string[] {
  const named = FIELDS.filter(field => field.title.test(title) || /systemadmin/i.test(title) && has(field.skills, "Active Directory"));
  // Beside the field in the title, another one counts only when the advert clearly asks for it too.
  const telling = asked.filter(skill => !has(EVERYWHERE, skill));
  const fields = named.length ? FIELDS.filter(field => named.includes(field) || telling.filter(skill => has(field.skills, skill)).length >= 3) : FIELDS.filter(field => asked.filter(skill => has(field.skills, skill)).length >= 2);
  return [...new Set(fields.flatMap(field => field.skills))];
}
/** What a person has of the job's field. */
export const closeSkills = (title: string, asked: readonly string[], own: readonly string[]) => { const field = fieldSkills(title, asked); return own.filter(skill => has(field, canonicalSkill(skill))); };
