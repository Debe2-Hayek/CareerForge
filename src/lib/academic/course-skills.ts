/*
 * What a course usually teaches, guessed from its name so nobody starts from an empty box. The student sees and can change
 * the list. Written by hand; each word matches topics of CareerForge's career roadmaps (checked in academic.test.ts).
 */
const rules: [RegExp, string[]][] = [
  [/data ?struct|algorithm|structures? de donn/, ["Programming basics", "Clean code"]],
  [/object.?orient|\boop\b|orient[ée]e? objet/, ["Classes and objects", "Object-oriented design", "Design patterns"]],
  [/intro.*program|program+ing (1|i|fund|princ)|computer program|programmation/, ["Programming basics"]],
  [/\bpython\b/, ["Python"]], [/\bjava\b/, ["Java", "Classes and objects"]], [/\bc\+\+|\bc prog|langage c\b/, ["C for hardware", "Programming basics"]],
  [/database|base.? de donn|\bsql\b|\bdbms\b/, ["SQL", "Database design", "Transactions and isolation", "Indexes and query plans"]],
  [/web|internet program/, ["HTML", "CSS", "JavaScript", "HTTP", "REST APIs"]],
  [/mobile|android/, ["Mobile design guidelines", "App architecture", "Android Studio"]], [/\bios\b|swift/, ["Swift basics", "Xcode"]],
  [/operating system|syst[eè]mes? d.exploitation/, ["Operating systems", "Operating system basics", "Processes and services", "Linux", "Concurrency"]],
  [/linux|unix|shell/, ["Linux", "Shell scripting"]],
  [/(?<!neural )network|r[ée]seaux(?! de neurones)/, ["Networking fundamentals", "TCP and UDP", "OSI and TCP/IP models", "IP addressing", "DNS", "HTTP"]],
  [/wireless|mobile comm/, ["Wireless"]],
  [/security|s[ée]curit[ée]|cyber/, ["Security principles", "Threat modelling", "OWASP Top 10", "Authentication", "Authorisation"]],
  [/crypto(?!.*curr)/, ["Cryptography basics", "HTTPS and TLS"]], [/ethical hack|penetration/, ["Penetration testing", "Rules of engagement", "Web security labs"]],
  [/forensic/, ["Digital forensics basics", "Evidence and forensics"]],
  [/software eng|g[ée]nie logiciel|software dev|software proj/, ["Agile and Scrum", "Git", "Unit testing", "Requirements documents", "UML", "Code review"]],
  [/software (design|arch)|design pattern/, ["Design patterns", "SOLID principles", "System design", "Architecture decision records"]],
  [/software (test|qual)|quality assurance/, ["Unit testing", "Integration testing", "End-to-end testing", "Test design techniques", "Bug reports"]],
  [/distributed|syst[eè]mes? r[ée]partis/, ["Microservices", "CAP and consistency", "Message queues and streams", "System design"]],
  [/cloud/, ["Cloud concepts", "Containers with Docker", "Identity and access management", "Infrastructure as code"]], [/devops/, ["CI/CD", "Containers with Docker", "Kubernetes", "Infrastructure as code", "Monitoring and alerting"]],
  [/artificial intel|\bai\b|intelligence artificielle/, ["Machine learning basics", "Evaluating AI systems", "Responsible AI"]],
  [/machine learn|apprentissage auto/, ["Machine learning basics", "Model evaluation", "Feature engineering", "scikit-learn", "Trees and ensembles", "Regression"]],
  [/deep learn|neural net/, ["Neural networks", "PyTorch", "Convolutional networks", "Transformers"]],
  [/natural language|\bnlp\b/, ["Natural language processing", "Embeddings", "Transformers"]], [/computer vision|image proc/, ["Computer vision", "Convolutional networks"]],
  [/data (sci|min|anal)|big data|analytics/, ["pandas", "Data cleaning", "Exploratory data analysis", "Data visualisation"]], [/big data|data eng|data ware/, ["Warehouses and lakes", "ETL and ELT", "Distributed processing", "Dimensional modelling"]],
  [/visuali[sz]/, ["Data visualisation", "Dashboards"]], [/business intel/, ["Dashboards", "KPI design", "Power BI"]],
  [/statisti/, ["Statistics", "Probability", "Hypothesis testing"]], [/probabil/, ["Probability", "Statistics"]], [/linear alg|alg[eè]bre lin/, ["Linear algebra", "Vectors"]], [/calcul/, ["Calculus for ML"]],
  [/human.?computer|\bhci\b|user (exp|int)|\bux\b|interaction homme/, ["User research", "Usability testing", "Wireframes and prototypes", "Interaction design", "Accessibility"]],
  [/computer (arch|org)|architecture des ord/, ["Hardware", "Memory and power", "Digital logic"]], [/digital (logic|sys|elec|des)|logique/, ["Digital logic"]], [/electronic|circuit/, ["Basic electronics", "Reading datasheets"]],
  [/embedded|microcontrol|microproc|\biot\b|internet of things/, ["Microcontroller basics", "Interrupts and timers", "C for hardware", "UART, I2C and SPI", "MQTT"]],
  [/game/, ["The game loop", "Vectors", "Collision detection", "Game programming patterns"]], [/graphics|infographie/, ["Graphics programming", "Shaders", "Matrices and transforms"]],
  [/blockchain/, ["What a blockchain is", "Consensus", "Solidity"]], [/project manage|gestion de projet/, ["Estimation and planning", "Managing risk", "Agile and Scrum"]],
  [/systems? anal|information sys|analyse des syst/, ["Requirements documents", "UML", "Process maps", "Data models"]], [/technical (writ|comm)|report writ/, ["Technical writing"]],
  [/capstone|senior proj|final.?year|graduation proj|projet de fin/, ["Portfolio and case studies", "Git", "Technical writing"]], [/entrepreneur/, ["Business models", "Validating demand"]], [/ethic/, ["Law and ethics", "Responsible AI"]]
];

export function suggestTeaches(courseName: string): string[] {
  const name = courseName.toLowerCase();
  return [...new Set(rules.flatMap(([pattern, skills]) => pattern.test(name) ? skills : []))].slice(0, 12);
}
export const suggestedSkills = [...new Set(rules.flatMap(([, skills]) => skills))];
