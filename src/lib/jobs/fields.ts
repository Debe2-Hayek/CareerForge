// Professions for the job catalogue: safe to import in the browser and on the server.

export const fieldLabels = {
  software: "Software & IT", data: "Data & AI", engineering: "Engineering & construction", design: "Design & creative",
  marketing: "Marketing & communication", sales: "Sales & business", support: "Customer service", finance: "Finance & accounting",
  hr: "HR & recruiting", product: "Product & projects", operations: "Operations & administration", logistics: "Logistics & supply chain",
  health: "Health & care", education: "Education & research", hospitality: "Hotels, food & retail", legal: "Legal & compliance",
  writing: "Writing & translation", other: "Other"
} as const;
export type FieldKey = keyof typeof fieldLabels;
export const fieldKeys = Object.keys(fieldLabels) as [FieldKey, ...FieldKey[]];

/**
 * Checked in this order, so the narrower profession wins ("Medical Sales Representative" is sales, "Nurse Educator" is
 * health). English first, with the common German, French and Dutch job words that European listings use.
 */
const patterns: [FieldKey, RegExp][] = [
  // Paid tasks that check AI answers: they name every subject and language, but the work is data labelling.
  ["data", /\bAI (train(er|ing)|evaluat\w*|safety|task audit\w*|content review\w*|agent tester)\b/i],
  ["hr", /\b(recruit\w*|talent (acquisition|partner|sourc\w*)|human resources|hr|people (operations|partner|ops|business)|payroll|personalreferent\w*|personalsachbearbeiter\w*|ressources humaines)\b/i],
  ["legal", /\b(legal|lawyer|attorney|paralegal|counsel|compliance|aml|kyc|jurist\w*|rechts\w+|regulatory|law enforcement|juriste|avocat\w*)\b/i],
  ["sales", /\b(sales|account (executive|manager|director)|business develop\w*|bdr|sdr|telesales|client partner|commercial (manager|director|lead)|partnerships?|vertrieb\w*|\w*verkäufer\w*|verkauf\w*|key account|technico-commercial\w*|commercial[e]?)\b/i],
  ["health", /\b(nurs(e|es|ing)|doctor|physician|medical|clinical|pharmac\w*|therap\w*|dentist|dental|caregiver|patient|healthcare|health care|psycholog\w*|veterinar\w*|pflege\w*|arzt|ärzt\w*|medizin\w*|zahn\w*|infirmi\w*|médecin|radiolog\w*|midwife|dietit\w*|nutrition\w*|verple\w*|ernährungsberat\w*|pathologist|pediatric\w*|hospitalist)\b/i],
  ["education", /\b(teacher|teaching|tutor\w*|lecturer|professor|instructor|curriculum|educat\w*|trainer|school|academic|phd|postdoc\w*|research (assistant|fellow|associate)|lehrer\w*|erzieher\w*|enseignant\w*|ausbilder\w*)\b/i],
  ["hospitality", /\b((?<!de )chef(?! de projet)|cook|kitchen|waiter|waitress|barista|bartender|food (&|and) beverage|housekeep\w*|front desk|receptionist|guest (service|relation|experience)\w*|butcher\w*|baker|cashier|(store|shop|restaurant|hotel) (manager|assistant|associate|supervisor|staff|lead)|koch|köch\w*|küche\w*|kellner\w*|filial\w*|cuisin\w*|réceptionniste|vendeu\w*|serveu\w*|food service|catering|tourism|travel consultant|flight attendant|cabin crew)\b/i],
  ["finance", /\b(account(ant|ing|ants)|econom\w*|financ\w*|audit\w*|tax|treasur\w*|bookkeep\w*|controller|controlling|actuar\w*|credit|risk (analyst|manager)|investment|banker|banking|buchhalt\w*|steuer\w*|comptab\w*|bilanz\w*|m&a|equity|trader|trading|payable|receivable)\b/i],
  ["writing", /\b(writer|copywrit\w*|editor(?!.{0,12}video)|journalis\w*|translat\w*|proofread\w*|content (writer|editor|specialist)|linguist\w*|interpreter|redakteur\w*|übersetz\w*|author|transcri\w*)\b/i],
  ["design", /\b(design(er|ers)?|ux|ui|illustrat\w*|animat\w*|video (editor|producer)|artist|creative|photograph\w*|art director|graphic\w*|architecte? d'intérieur|gestalter\w*|motion)\b/i],
  ["marketing", /\b(marketing|seo|sem|social media|brand|growth|communications?|public relations|pr manager|campaign|influencer|community (manager|lead)|content|advertis\w*|media buyer|crm|kommunikation\w*|communication|affiliate)\b/i],
  ["support", /\b(customer (service|support|success|care|experience)|support (agent|specialist|representative|associate)|call cent(er|re)|help ?desk|kundenservice|kundenbetreu\w*|kundenberat\w*|service client)\b/i],
  ["data", /\b(data|machine learning|ml|ai|artificial intelligence|analytics|business intelligence|bi (developer|analyst)|statistic\w*|nlp|llm|computer vision|ki)\b/i],
  ["product", /\b(product (manager|owner|lead|director|analyst)|project (manager|coordinator|lead|officer)|program(me)? (manager|coordinator|officer|director|lead)|scrum master|pmo|projektleit\w*|projektmanag\w*|chef de projet|projectleider|product)\b/i],
  ["engineering", /\b(mechanical|electrical|electronics?|civil|structural|construction|chemical|industrial|manufactur\w*|drilling|petroleum|hvac|plumb\w*|welder|maintenance|mechanic|electrician|mechatron\w*|aerospace|automotive|railway|bauleit\w*|elektr\w*|quantity surveyor|surveyor|autocad|hse)\b/i],
  ["software", /\b(software|computer (science|engineering)|information technology|informatics|develop(er|ers|ment)|entwickl\w*|développeu\w*|front[- ]?end|back[- ]?end|full[- ]?stack|devops|sre|site reliability|cloud|infrastructure|qa|quality assurance|test automation|cyber ?security|security (engineer|analyst|architect)|information security|network (engineer|administrator)|system(s)? (engineer|administrator|analyst)|it (support|specialist|manager|administrator|consultant)|informatik\w*|systemadministrator\w*|programmer|web|mobile|ios|android|blockchain|solutions? (architect|engineer)|platform engineer|technical support|sap|erp|unity|game|linux|database|kernel|identity|(?<!sales )engineer(ing)?|technical staff|architect|scraping|softwareentwickl\w*|\w*programmierer\w*)\b/i],
  ["logistics", /\b(logisti\w*|supply chain|warehouse|driver|delivery|procurement|purchas\w*|buyer|inventory|fulfil\w*|shipping|freight|transport\w*|courier|fleet|lager\w*|fahrer\w*|einkauf\w*|einkäufer\w*|chauffeur\w*|fulfillment|dispatch\w*)\b/i],
  ["engineering", /\b(\w*ingenieur\w*|ingénieur\w*|technician|\w*techniker\w*|technicien\w*|architecture|landschapsarchitect\w*|production|produktion\w*|monteur\w*|schlosser\w*|operator|quality)\b/i],
  ["hospitality", /\b(hotels?|restaurants?|hospitality|retail|store|shop|guest|merchandis\w*)\b/i],
  ["operations", /\b(operations?|admin\w*|office|assistant|assistenz|secretar\w*|sekret\w*|coordinator|data entry|executive|chief|ceo|coo|general manager|geschäftsführ\w*|sachbearbeit\w*|strategy|consult\w*|berater\w*|projektkoordinat\w*|business analyst|event\w*|management|manager)\b/i]
];
/** The profession of a listing: its title decides; the source's own categories only when the title says nothing. */
export function fieldOf(title: string, categories = ""): FieldKey {
  for (const text of [title, categories.replace(/[-_/]/g, " ")]) for (const [field, pattern] of patterns) {
    // "Manager" or "Assistant" alone is weak: let the source's category speak first.
    if (field === "operations" && text === title && categories) { const better = fieldOf(categories); if (better !== "other") return better; }
    if (pattern.test(text)) return field;
  }
  return "other";
}
