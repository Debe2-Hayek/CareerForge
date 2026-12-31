/**
 * Which job titles belong to a career, for counting the skills its current listings ask for (report FR-4.3).
 * Measured on the live listings with scripts/measure-skill-demand.ts. In a pattern "<" begins a word and ">" ends one.
 * A title may belong to more than one career ("DevOps / Cloud Engineer").
 */
type TitleRule = {
  match: string;
  /** Titles that fit the pattern but are another job. */
  not?: string;
  /** Sister career whose listings are added when this one has too few of its own. */
  near?: string;
  /** General words (see demand.ts) that are a real skill in this career. */
  keep?: string[];
};
const dev = "(developers?|engineers?|entwickler\\w*|programmers?|développeu\\w*)";
const mobile = `<(mobile|flutter|react native|cross[- ]platform) (app |software |application )?${dev}`;

export const careerTitles: Record<string, TitleRule> = {
  // Web, mobile and software
  frontend: { match: `<front[- ]?end>|<(react|vue|angular|javascript|typescript|ui|web)(\\.?js)?(/\\w+)? ${dev}|<webentwickler`, not: "react native|full[- ]?stack|back[- ]?end|manager" },
  backend: { match: `<back[- ]?end>|<(java|python|php|node(\\.?js)?|golang|go|ruby|\\.net|c#|django|laravel|api) ${dev}|<(php|java|python)-entwickler`, not: "full[- ]?stack|front[- ]?end|manager" },
  "full-stack": { match: "<full[- ]?stack>", not: "manager|marketer|marketing|designer" },
  android: { match: `<android> ?${dev}|${dev}.*<android>|<android (architect|lead)|<kotlin ${dev}|${mobile}`, not: "manager|rater", near: "ios" },
  ios: { match: `<ios> ?${dev}|${dev}.*<ios>|<ios (architect|lead)|<swift ${dev}|${mobile}`, not: "manager|rater", near: "android" },
  "game-developer": { match: `<(game|games|gameplay|unity|unreal|godot)>.*${dev}`, not: "manager|gamification" },
  qa: { match: "<(qa|sdet)>|<test(ing)? (automation|engineer)|<automation tester|<(software|manual) tester|<(software|test) quality|<softwaretester", not: "train(er|ing)|evaluat|<call>|content|clinical|manufactur|mechanical|food|pharma|customer|laborator", keep: ["Quality Control"] },
  "software-architect": { match: "<(software|solutions?|application|enterprise|systems?|technical|cloud|it)[- ]architect", not: "sales|account|partner" },
  "embedded-engineer": { match: "<(embedded|firmware|fpga|rtos|microcontroller)>", not: "sales|finance|analyst" },
  blockchain: { match: `<(blockchain|web3|smart contracts?|solidity|defi)>.*${dev}|${dev}.*<(blockchain|web3|solidity)>`, not: "sales|dev ?ops", near: "backend" },
  "technical-writer": { match: "<technical (writer|editor|author)|<documentation (engineer|specialist|writer)|<technische\\w* redakteur", keep: ["Content Writing", "Translation"] },
  "accessibility-specialist": { match: "<accessibility>|<a11y>", near: "ux-design" },
  // Data and AI
  "data-analyst": { match: "<data (analyst|analytics)|<(product|marketing|insights?|reporting|business data|analytics) analyst|<datenanalyst", not: "engineer|manager|sales" },
  "bi-analyst": { match: "<(bi|business intelligence|power ?bi|tableau)>.*(analyst|developer|engineer|specialist|consultant)", near: "data-analyst" },
  "data-scientist": { match: "<data scien(tist|ce)|<applied scientist|<statistician", not: "manager|sales" },
  "data-engineer": { match: "<(data|analytics|etl|big data|databricks|snowflake) (platform |warehouse |pipeline )?(engineer|developer)", not: "manager|sales" },
  "machine-learning": { match: "<(machine learning|ml|deep learning|computer vision|nlp)>.*(engineer|scientist|researcher|developer)", not: "ml ?ops|sales|manager" },
  mlops: { match: "<ml ?ops>|<(ml|ai|machine learning) (platform|infrastructure|systems)>", not: "sales|manager|full[- ]?stack|network|founder", near: "machine-learning" },
  "ai-engineer": { match: `<(ai|artificial intelligence|llms?|genai|generative ai|agentic|ki)>.*${dev}`, not: "sales|train|evaluat|annotat|security|account|support|solutions?|network|infrastructure" },
  "ai-product-builder": { match: "<ai product|<(ai|llm|genai) (builder|automation)|<prompt engineer|<ai product>|<no[- ]?code", not: "sales|train|evaluat|marketing|people|designer", near: "ai-engineer" },
  "ai-security": { match: "<(ai|ml|llm)>.*(security|red team)", not: "sales|full[- ]?stack|account", near: "cyber-security" },
  // Cloud, networks and support
  devops: { match: "<dev ?ops>|<(platform|release|build|ci/cd) engineer", not: "manager|sales" },
  "cloud-engineer": { match: "<(cloud|aws|azure|gcp|infrastructure)>.*(engineer|developer|administrator|specialist)", not: "sales|security|manager|account|support|field" },
  "site-reliability-engineer": { match: "<site reliability|<sre>|<reliability engineer", not: "manager|sales" },
  "network-engineer": { match: "<network (operations |security |infrastructure |support )?(engineer|administrator|specialist|technician)|<netzwerk(administrator|techniker|ingenieur)", not: "sales", near: "it-support" },
  "postgresql-dba": { match: "<(database|sql|postgres(ql)?|oracle|mysql) (administrator|engineer|developer|reliability)|<dba>|<datenbank(administrator|entwickler)", near: "data-engineer" },
  "it-support": { match: "<it[- ]support|<technical support|<(application|desktop) support|<(help|service) ?desk|<it (specialist|technician|administrator)|<systems? (&|and|/)? ?(network )?administrator|<(it-)?systemadministrator|<fachinformatiker", not: "manager|sales|chromatography|medical", keep: ["Customer Service"] },
  // Security
  "cyber-security": { match: "<(cyber ?security|cyber|information security|it[- ]security|security) (analyst|engineer|specialist|consultant|operations)", not: "sales|guard|social", keep: ["Compliance", "Auditing"] },
  "soc-analyst": { match: "<soc>.*(analyst|engineer)|<security operations|<security analyst|<(incident response|incident responder|threat|detection)>.*(analyst|engineer|specialist|responder)", not: "fraud", near: "cyber-security", keep: ["Compliance", "Auditing"] },
  "penetration-tester": { match: "<penetration|<pentest|<offensive security|<(red team|ethical hack)", near: "cyber-security", keep: ["Compliance", "Auditing"] },
  devsecops: { match: "<dev ?sec ?ops>|<(application|product|cloud|appsec) security (engineer|specialist)", near: "cyber-security" },
  "grc-analyst": { match: "<grc>|<(security|it|privacy|data protection)>.*(compliance|governance|risk)|<(privacy|data protection) (analyst|officer|specialist|manager|engineer)", keep: ["Compliance", "Auditing"], near: "cyber-security" },
  // Design, product and customers
  "ux-design": { match: "<(ux|ui|ui ?/ ?ux|ux ?/ ?ui|user experience) (design|research)|<ux>", not: "engineer|developer|writer|entwickler|motion" },
  "product-designer": { match: "<product design(er)?>|<(ux|ui|ui ?/ ?ux|ux ?/ ?ui) designer", not: "engineer|mechanical|industrial" },
  "product-manager": { match: "<product (manager|owner|lead)>|<produktmanager", not: "marketing|sales|counsel" },
  "engineering-manager": { match: "<(software |platform |data |frontend |backend |ai )?engineering (manager|lead|director)>|<(manager|head|director),? (of )?(software )?engineering|<tech(nical)? lead>", not: "sales|civil|mechanical|electrical|construction|process|manufacturing|solutions|industry 4", keep: ["Budgeting"] },
  "business-analyst": { match: "<(business|business systems|process|functional|requirements)[- ]analyst", not: "intelligence" },
  "forward-deployed-engineer": { match: "<forward[- ]deployed|<(solutions?|implementation|customer|deployment) engineer", not: "sales|head of", keep: ["Customer Service"] },
  "developer-relations": { match: "<developer (relations|advocate|evangelist|marketing|community)|<devrel>", keep: ["Social Media", "Content Writing"], near: "technical-writer" }
};

const compile = (pattern: string) => new RegExp(pattern.replace(/<(?![=!])/g, "(?<![\\p{L}\\p{N}])").replace(/>/g, "(?![\\p{L}\\p{N}])").replace(/\\w/g, "[\\p{L}\\p{N}]"), "iu");
const compiled = Object.entries(careerTitles).map(([id, rule]) => ({ id, match: compile(rule.match), not: rule.not ? compile(rule.not) : null }));

/** The rule for a career an admin added: one of its job titles, also in the plural. The database uses the same rule (career_suggestions). */
export const titleRule = (titles: readonly string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${titles.map(title => title.trim().replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&").replace(/\s+/g, "\\s+")).join("|")})s?(?![\\p{L}\\p{N}])`, "iu");

/** Every career a job title belongs to; most titles belong to none. */
export function careersOf(title: string): string[] {
  return compiled.filter(rule => rule.match.test(title) && !rule.not?.test(title)).map(rule => rule.id);
}
