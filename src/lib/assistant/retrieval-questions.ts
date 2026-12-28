/**
 * Labelled questions for measuring retrieval. Each names the passages that answer it, as a pattern
 * on "title | href". They were written before any search result was seen. `tune` questions may guide changes; `check`
 * questions only measure them.
 */
export type RetrievalQuestion = { q: string; want: RegExp };
export const tune: RetrievalQuestion[] = [
  { q: "How do SQL joins work?", want: /join/i },
  { q: "What is a primary key and how do I design tables?", want: /database design|relational|table|keys|schema|model/i },
  { q: "why do I need unit tests", want: /unit test|testing/i },
  { q: "k8s basics", want: /kubernetes/i },
  { q: "How do I put my app in a container?", want: /docker|container/i },
  { q: "what does a SOC analyst do", want: /soc analyst|soc-analyst/i },
  { q: "roadmap for becoming a data analyst", want: /data analyst roadmap|\/data-analyst/i },
  { q: "How can I stop attackers injecting SQL into my forms?", want: /injection|input validation|owasp|web security/i },
  { q: "What is the difference between authentication and authorization?", want: /authenti|authori[sz]/i },
  { q: "make my website usable for blind people", want: /accessib|screen reader|aria|semantic/i },
  { q: "my page loads slowly, how do I speed it up", want: /performance|core web vitals|lazy|caching/i },
  { q: "beginner project idea with python", want: /project:.*(python|data|backend|automation|script)/i },
  { q: "what are embeddings in AI", want: /embedding/i },
  { q: "how do I write better prompts", want: /prompt/i },
  { q: "how do I undo a commit", want: /git/i },
  { q: "What is overfitting?", want: /overfit|generali[sz]|evaluation|regulari[sz]|ml-basics|machine learning/i },
  { q: "p value and hypothesis tests", want: /hypothes|p-value|statistic|significance/i },
  { q: "how do pivot tables work in Excel", want: /pivot/i },
  { q: "How do I prove a skill so employers believe it?", want: /skill checks|verify your profile/i },
  { q: "where can I see jobs in Lebanon", want: /find opportunities/i },
  { q: "What should I put in my portfolio?", want: /portfolio/i },
  { q: "how to prepare for a technical interview", want: /interview/i },
  { q: "What does Self-declared mean on my skills?", want: /verify your profile/i },
  { q: "how does DNS turn a name into an address", want: /dns|domain name|internet/i }
];
export const check: RetrievalQuestion[] = [
  { q: "What is a REST API?", want: /rest\b|\bapi/i },
  { q: "how do indexes make queries faster", want: /index/i },
  { q: "What is CI/CD and why use it?", want: /ci\/cd|continuous|pipeline|github actions/i },
  { q: "store passwords safely", want: /password|hash|authenti|secret/i },
  { q: "How do I manage state in React?", want: /state/i },
  { q: "what is big O notation", want: /big o|complexity|algorithm/i },
  { q: "infrastructure as code with terraform", want: /terraform|infrastructure as code/i },
  { q: "How do I split up a program into reusable pieces?", want: /function|module|component|reuse|clean code|design/i },
  { q: "track down why my program crashes", want: /debug|error|exception|crash/i },
  { q: "how do neural networks learn", want: /neural|deep learning|backprop|training/i },
  { q: "keep machine learning models healthy after release", want: /monitor|drift|mlops/i },
  { q: "What is a data warehouse?", want: /warehouse/i },
  { q: "clean messy data", want: /clean/i },
  { q: "charts that are easy to read", want: /visuali[sz]|chart|dashboard/i },
  { q: "talk to users to find out what they need", want: /user research|interview|talking to users|discovery|requirements/i },
  { q: "wireframes and prototypes", want: /wirefram|prototyp/i },
  { q: "what is threat modelling", want: /threat model/i },
  { q: "GDPR and personal data", want: /gdpr|privacy|personal data/i },
  { q: "how do I become a penetration tester", want: /penetration/i },
  { q: "linux permissions", want: /permission|linux|users and/i },
  { q: "offline mobile app storage", want: /offline|storage|persist|room|core data/i },
  { q: "project to practise kubernetes", want: /project:.*(kubernetes|devops|cloud|platform)|kubernetes/i },
  { q: "find a free hands-on workshop", want: /workshops page/i },
  { q: "compare my CV with a job posting", want: /cv analysis page/i },
  { q: "track the jobs I applied for", want: /applications page/i },
  { q: "which careers am I closest to", want: /career analysis page/i },
  { q: "how do I save money on cloud costs", want: /cost/i },
  { q: "What is a message queue for?", want: /queue|messag|event/i }
];
/** About the site itself. Written on 28 December 2026, before the guide's texts were added to the search and before seeing any result. */
export const site: RetrievalQuestion[] = [
  { q: "how do I get a skill verified?", want: /skill checks page|verify your profile/i },
  { q: "can I fill in my profile from my CV?", want: /my profile page/i },
  { q: "how many questions are in a skill check?", want: /skill checks page/i },
  { q: "can I edit the CV that the AI wrote?", want: /cv & portfolio page/i },
  { q: "do I apply for jobs here or on the employer's site?", want: /find opportunities page/i },
  { q: "I am new on this website, what do I do first?", want: /overview page|my profile page/i },
  { q: "how do I see which skills I am missing?", want: /career analysis page/i },
  { q: "is my learning progress saved?", want: /learning roadmap page/i },
  { q: "where can I save jobs that I like?", want: /find opportunities page/i },
  { q: "I am not sure what to do now on CareerForge", want: /overview page/i }
];
/** Nothing in the content answers these, so the search should return nothing. */
export const offTopic = ["hi", "thanks a lot!", "What is the weather in Beirut tomorrow?", "recipe for tabbouleh", "who won the football world cup", "ok great", "write me a love poem", "which bus goes to Tripoli"];
