// CareerForge lists computer science jobs only. These are its fields; safe to import in the browser and on the server.

export const fieldLabels = {
  software: "Web & software", ai: "AI & machine learning", data: "Data & analytics", cloud: "Cloud & DevOps", security: "Cyber security",
  it: "IT systems & support", testing: "Testing & quality", design: "UI/UX design", product: "Product & IT projects"
} as const;
export type FieldKey = keyof typeof fieldLabels;
export const fieldKeys = Object.keys(fieldLabels) as [FieldKey, ...FieldKey[]];
export const isField = (value: unknown): value is FieldKey => typeof value === "string" && Object.hasOwn(fieldLabels, value);

/** Paid tasks that grade or write AI answers: they name every language and subject, but nobody builds software in them. */
const aiTasks = /\b(AI|data) (language )?(train(er|ing)|evaluat\w*|rater|task audit\w*|content review\w*|safety evaluat\w*|agent tester|mentor|data (specialist|contributor|collector))\b|\b(voice act(or|ing)|language (specialist|expert|evaluator)|AI research project|evaluation (expert|specialist)|data (contributor|collector|entry|labell?\w*|annotat\w*)|rater|annotator|language alignment|(AI )?task creation|AI (\w+ )?(training|trainer)|conversation evaluator)\b/i;
/** A clear computer job, whatever its team is called: "Python Engineering Manager, Commercial Systems". */
const clearly = /\b((software|web|back[- ]?end|front[- ]?end|full[- ]?stack|dev ?ops|machine learning|ml|data|cloud|linux|python|java|golang|mobile|ui ?\/ ?ux|ux ?\/ ?ui)([ /-][\w/]+)? (engineer(ing)?( manager)?|developer|scientist|architect|designer)|engineering manager(?=,)|bi[- ]developer)\b/i;
/** Titles that borrow computer words for another job. */
const elsewhere = [
  /\b(sales|pre-?sales|account (executive|manager|director)|business develop\w*|bdr|sdr|lead generation|partnerships?|alliances?|vertrieb\w*|verkauf\w*|verkäufer\w*|commercial[e]?|technico-commercial\w*|go[- ]to[- ]market|gtm|marketing (manager|specialist|lead|director|coordinator|intern)|marketer|seo|social media|user acquisition|recruit\w*|talent|human resources|hr|people (operations|partner|ops)|payroll|sourcing|procurement|purchas\w*|buyer|customer (success|service)|creative director|head of people|people analytics|paid social|volunteer|influencer|(partner|market) development|right hand|steuer\w*)\b/i,
  /\b(counsel|lawyer|attorney|paralegal|nurs(e|ing)|physician|doctor|pharmac\w*|therap\w*|teacher|tutor\w*|lecturer|professor|instructor|lehrer\w*|coach|underwrit\w*|accountant|bookkeep\w*|driver|warehouse|chef de (chantier|cuisine)|cook|editor|(?<!technical )writers?|journalis\w*|translat\w*|copywrit\w*|artist|illustrat\w*|animator|3d (artist|animator|model\w*)|(?<!computer )graphics?( and \w+)? design\w*|motion graphic\w*|video (edit\w*|produc\w*)|photograph\w*|interior|fashion|brand design\w*)\b/i,
  /\b(mechanical|electrical|electronics?|elektro\w*|elektrisch\w*|civil|structural|construction|chemical|hvac|plumb\w*|weld\w*|manufactur\w*|fertigung\w*|aerodynamic\w*|aerospace|flight|uav|drone|aircraft|payload|composite|battery|railway|bauleit\w*|geotech\w*|cnc|cam|cmm|cad|sps|plc|pcb|analog|asic|rf|mems|optical|hardware|physical (design|verification)|munition\w*|ordnance|drilling|petroleum|automobil\w*|kfz\w*|mechatron\w*|field service|controls engineer|process engineer|drug|clinical|biolog\w*|(?<!data )cent(er|re) (warehouse|facilit\w*))\b/i,
  // Found among the live jobs on 1 January 2027: a "cloud kitchen" is a restaurant, and "access control" here means doors and cameras.
  /\b(kitchen|restaurant|low voltage|cctv|chromatograph\w*|accounting manager|outbound|co-?founder|partner manager|supplier|retail operations|community[- ]manager\w*|venture development|domain researcher|economic model\w*|radar (navigation|signal)|gnc|(product|category|agentic) marketing|marketing (associate|campaign)|performance marketing (&|and))\b/i
];

/** Checked in this order, so the narrower field wins: a "Cloud Security Engineer" works in security. */
const patterns: [FieldKey, RegExp][] = [
  ["security", /\b(cyber ?-?security|cyber (analyst|engineer|defen[cs]e|risk|threat)|(information|it|ict|cloud|application|product|network|platform|data|offensive|infrastructure)[- ]?security|appsec|infosec|security (engineer\w*|analyst|architect|operations|research\w*|consultant|specialist|developer)|soc analyst|penetration|pentest\w*|red team\w*|dev ?sec ?ops|cryptograph\w*|cryptanalysis|grc|incident respon\w*|threat (intel\w*|hunt\w*|detect\w*)|vulnerabilit\w*|it (audit\w*|risk|compliance)|it[- ]sicherheit\w*|data (protection|privacy)|iam (engineer|specialist)|identity (and|&) access)\b/i],
  ["testing", /\b(sdet|(qa|software quality|quality assurance) (automation |software |test )?(engineer|analyst|tester|lead|automation|specialist|manager)|qa|test automation|automation test\w*|(software|manual|game|mobile) test\w*|test engineer|softwaretest\w*|testautomat\w*|platform quality)\b/i],
  ["ai", /\b(ai|a\.i\.|ki|artificial intelligence|machine learning|ml|deep learning|llms?|genai|generative|nlp|natural language processing|computer vision|ml ?ops|prompt engineer|agentic|inference|knowledge engineer)\b/i],
  ["cloud", /\b(dev ?op'?s|sre|site reliability|cloud|aws|azure|gcp|kubernetes|platform engineer\w*|infrastructure (engineer\w*|architect|lead|specialist)|(release|configuration) (engineer|manager)|build (automation )?engineer|bazel|hpc|sddc|software-defined)\b/i],
  ["data", /\b(data (analy\w*|engineer\w*|scien\w*|architect\w*|platform|warehouse|governance|model\w*|management|manager|specialist|consultant|developer|product|lead)|datenanalyst\w*|analytics( engineer\w*)?|business intelligence|bi (developer|analyst|engineer|consultant|specialist)|power ?bi|tableau|etl|databricks|snowflake|sql (developer|analyst|engineer)|database|dba|datenbank\w*|applied scientist|statistician|ontologist|(product|marketing|insights?|reporting) analyst)\b/i],
  ["design", /\b(ux|ui|user experience|user interface|usability|product design(er)?|interaction design(er)?|web design(er)?|figma|webdesign\w*)\b/i],
  ["product", /\b((technical|digital|software|it|agile|web|platform|erp)[- ]+(project|program(me)?|product|delivery) (manager|owner|lead|coordinator|officer)|(it|software)[- ]projekt\w*|product (manager|owner|lead|management)|head of product|produktmanager\w*|scrum master|agile coach|project manager.{0,6}(software|it|digital)|(business systems|it business|functional|requirements|business) analyst|engineering manager|(web |software )development manager|(?<!learning (&|and) )development manager|chief technology officer|cto|(vp|head|director|manager),? (of )?(software )?engineering|tech(nical)? lead)\b/i],
  ["software", /\b(software(?!-? licen)\w*|computer (science|engineering|graphics)|informatics|\w*informatik\w*(?<!fachinformatik\w*)|information technology|développeu\w*|entwickler\w*|anwendungsentwickl\w*|webentwickl\w*|programm(er|ing|ierer\w*)|front[- ]?end|back[- ]?end|full[- ]?stack|developers?|web (engineer|master)|(mobile|ios|android|flutter|react|java|javascript|typescript|python|php|laravel|django|golang|rust|kotlin|swift|ruby|\.net|node(\.?js)?|c\+\+|c#|microservices?|blockchain|solidity|web3|embedded|firmware|kernel|compiler|unity|unreal|game|api|integration|graphics) (\w+ )?(engineer\w*|developer|architect|expert|programmer)|solutions? (architect|engineer)|software architect|(technical|tech|enterprise|application|system) architect|forward[- ]deploy\w*|scraping|firmware|robotics|fpga|cuda|compiler|technical (writer|author)|technische\w* redakteur\w*|developer (relations|advoca\w*|experience)|shopify|wordpress|webflow)\b/i],
  ["it", /\b(it (support|specialist|manager|administrator|consultant|operations?|engineer\w*|system\w*|technician|service|infrastructure|director|officer|lead|services?)|it-?(consultant|berater\w*|support|administrator|system\w*|leiter\w*)|help ?desk|service desk|desktop support|technical support|application support|applications? support|(network|system|systems|linux|windows|ubuntu|virtuali[sz]ation|hypervisor|storage|endpoint \w+) (engineer\w*|administrator|admin|specialist|operator|technician)|netzwerk\w*|sysadmin|sysops|systemadministrator\w*|fachinformatik\w*|sap|erp|salesforce|servicenow|workday|netsuite|dynamics 365|sharepoint|jira|system analyst|enterprise systems|data cent(er|re) (technician|engineer|operat\w*)|telecom\w* engineer)\b/i]
];
/** "Staff Engineer" may build bridges or software, so its category or its skills must say which. */
const unclear = /\b(engineer(ing)?|architect|developer|technical staff|technologist|consultant|researcher|scientist|builder)\b/i;
const computerCategory = /\b(software|web|mobile|dev ?ops|engineering software|information technology|computer|programming|it|data (science|engineering|analy\w*)|machine learning|artificial intelligence|cyber ?security)\b/i;
const computerSkills = new Set(["JavaScript", "TypeScript", "React", "React Native", "Next.js", "Vue", "Angular", "Node.js", "Python", "Django", "Flask", "FastAPI", "Java", "Spring", "Kotlin", "Swift", "C#", ".NET", "C++", "Go", "Rust", "PHP", "Laravel", "Ruby", "Flutter",
  "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis", "GraphQL", "REST APIs", "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Terraform", "CI/CD", "Linux", "Git", "Machine Learning", "TensorFlow", "PyTorch"]);

/**
 * The computer science field of a job, or null when it is another profession. Its title decides. The source's own
 * categories and the skills found in the text speak only when the title is unclear.
 */
export function fieldOf(title: string, categories = "", skills: readonly string[] = []): FieldKey | null {
  if (aiTasks.test(title) || !clearly.test(title) && elsewhere.some(pattern => pattern.test(title))) return null;
  for (const [field, pattern] of patterns) if (pattern.test(title)) return field;
  if (!unclear.test(title)) return null;
  return computerCategory.test(categories.replace(/[-_/]/g, " ")) || skills.filter(skill => computerSkills.has(skill)).length >= 2 ? "software" : null;
}
