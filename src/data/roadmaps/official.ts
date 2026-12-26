import type { RoadmapSource } from "./types";

// Tracks whose own topics link only to primary sources: standards bodies, public
// agencies, universities and the maker of the tool. `officialHosts` is the full
// list of sites allowed, and roadmaps.test.ts fails when a topic links elsewhere.
export const officialHosts = [
  // Standards bodies and public agencies
  "www.nist.gov", "csrc.nist.gov", "nvd.nist.gov", "www.itl.nist.gov", "www.cisa.gov", "www.first.org", "attack.mitre.org", "d3fend.mitre.org",
  "owasp.org", "cheatsheetseries.owasp.org", "eur-lex.europa.eu", "commission.europa.eu", "www.edpb.europa.eu", "www.iso.org", "www.omg.org",
  // Universities and non-profit teaching
  "ocw.mit.edu", "www.khanacademy.org", "seeing-theory.brown.edu",
  // The makers of the tool or method
  "sre.google", "docs.cloud.google.com", "learn.microsoft.com", "support.microsoft.com", "prometheus.io", "nmap.org", "www.wireshark.org",
  "docs.metasploit.com", "portswigger.net", "www.sleuthkit.org", "docs.scipy.org", "www.scrum.org", "www.atlassian.com"
];

export const officialRoadmaps: RoadmapSource[] = [
[{ id: "penetration-tester", kind: "role", title: "Penetration Tester", area: "security", tagline: "Find weaknesses with permission, and explain how to fix them.", keywords: ["penetration tester", "pentest", "ethical hacking", "ethical hacker", "red team", "offensive security"], courseTopics: ["Security", "Networking", "Linux"], related: ["cyber-security", "soc-analyst", "linux", "network-engineer", "devsecops"] }, `
## Rules first | Work only where you have written permission. | Write a one-page scope for testing a lab you own.
- Testing standards | How a professional test is planned, run and reported. | nist:pubs/sp/800/115/final
- Rules of engagement | Scope, dates, contacts and what is off limits. | nist:pubs/sp/800/115/final
- Responsible disclosure | Report flaws so they can be fixed safely. | owaspcs:Vulnerability_Disclosure_Cheat_Sheet.html
## Foundations | Understand the systems before testing them. | Explain what happens between typing an address and seeing a page.
- @networking
- @tcp-udp
- @http
- @linux
- @shell
- @python
- @cryptography
## Reconnaissance | Map what is exposed. | Scan your own lab and list every open service.
- Host and port scanning | Find live systems and the services they run. | nmap:book/man.html
- Service and version detection | Identify the software behind a port. | nmap:book/vscan.html
- Traffic analysis | Capture and read packets. | wshark:docs/wsug_html_chunked/
- Known vulnerabilities | Look up published flaws for a version. | nvd:vuln
## Web applications | Test the most common target. | Solve one lab for each topic in this section.
- @owasp-top10
- Web testing method | A complete checklist for web tests. | owasp:projects/web-security-testing-guide
- SQL injection | When input becomes part of a query. | ps:sql-injection
- Cross-site scripting | When input runs as code in a browser. | ps:cross-site-scripting
- Access control flaws | Reach data that belongs to someone else. | ps:access-control
- Authentication flaws | Weak logins, resets and sessions. | ps:authentication
+ Server-side request forgery | Make a server call what it should not. | ps:ssrf
+ API testing | Find and test undocumented endpoints. | ps:api-testing
## Exploitation in the lab | Prove impact without causing harm. | Exploit one practice machine and reset it afterwards.
- Exploitation frameworks | Use Metasploit on practice machines. | msf:
- Privilege escalation | How attackers gain more rights. | mitre:tactics/TA0004/
- Credential attacks | Guessing, spraying and stolen hashes. | mitre:tactics/TA0006/
+ Lateral movement | How attackers spread inside a network. | mitre:tactics/TA0008/
## Report | The report is the product. | Write up one lab finding for a manager and for a developer.
- Severity scoring | Rate findings with CVSS. | first:cvss/v4.0/user-guide
- Remediation advice | Suggest a fix the team can apply, such as validating input. | owaspcs:Input_Validation_Cheat_Sheet.html
- @tech-writing
- @interviews
* Lab assessment | beginner | Scan and document a practice network you own. | Written scope; Service list; Three recommendations | Nmap, Networking
* Web app test | intermediate | Test a deliberately vulnerable app from start to report. | Follow the OWASP guide; Evidence for each finding; CVSS scores | Web security
* Full test report | advanced | Run a complete authorised test in a lab. | Rules of engagement; Attack path mapped to ATT&CK; Retest after fixes | Reporting, MITRE ATT&CK
`],
[{ id: "soc-analyst", kind: "role", title: "SOC Analyst & Incident Responder", area: "security", tagline: "Spot attacks early and lead a calm, documented response.", keywords: ["soc analyst", "soc", "incident response", "blue team", "threat detection", "siem", "forensics"], courseTopics: ["Security", "Networking", "Linux"], related: ["cyber-security", "penetration-tester", "grc-analyst", "network-engineer", "linux"] }, `
## Foundations | Know what normal looks like. | Describe the normal traffic of your own computer for one hour.
- @cia
- @networking
- @tcp-udp
- @dns
- @linux
- Windows event logs | Where Windows records logins and changes. | ms:windows-server/administration/windows-commands/wevtutil
## Know the attacker | Name what you see. | Map one public incident report to ATT&CK techniques.
- ATT&CK matrix | A shared language for attacker behaviour. | mitre:resources/
- Phishing | The most common way in. | mitre:techniques/T1566/
- Ransomware | How it spreads and how to prepare. | cisa:stopransomware
- Exploited vulnerabilities | What attackers use right now. | cisa:known-exploited-vulnerabilities-catalog
## Collect and detect | Turn logs into alerts worth reading. | Write a rule that catches repeated failed logins.
- Log management | What to collect, keep and protect. | nist:pubs/sp/800/92/final
- What applications should log | Useful events without private data. | owaspcs:Logging_Cheat_Sheet.html
- SIEM basics | Collect, correlate and alert in one place. | ms:azure/sentinel/overview
- Query language for logs | Search events with KQL. | ms:kusto/query/
- Intrusion detection | Network and host sensors. | nist:pubs/sp/800/94/final
- Defensive techniques | Countermeasures matched to attacks. | d3f:
## Triage | Decide fast, and write down why. | Triage ten sample alerts and explain each decision.
- Alert triage | True or false, how bad, and what next. | ms:azure/sentinel/investigate-incidents
- Packet investigation | Follow a conversation on the wire. | wshark:docs/wsug_html_chunked/
- Severity and priority | Rank by impact, not by noise. | cisa:topics/cyber-threats-and-response/incident-response/cisa-national-cyber-incident-scoring-system-nciss
## Respond | Contain, remove, recover and learn. | Run a tabletop exercise with friends.
- Incident response life cycle | Prepare, detect, respond, recover and improve. | nist:pubs/sp/800/61/r3/final
- Response playbooks | Agreed steps before you need them. | cisa:resources-tools/resources/federal-government-cybersecurity-incident-and-vulnerability-response-playbooks
- Tabletop exercises | Practise decisions without a real incident. | cisa:resources-tools/services/cisa-tabletop-exercise-packages
- Evidence and forensics | Collect evidence so it can be trusted. | nist:pubs/sp/800/86/final
+ Disk analysis | Examine an image without changing it. | tsk:sleuthkit/docs.php
- Reviews without blame | Improve the system, not the person. | sre:sre-book/postmortem-culture/
- @tech-writing
- @interviews
* Alert log | beginner | Collect logs from one machine and explain ten events. | Sources listed; Normal and odd events; Short report | Logging
* Detection rules | intermediate | Write three rules mapped to ATT&CK. | Tested on sample data; False positives counted; Response step for each | SIEM, KQL
* Incident exercise | advanced | Plan and run a full practice incident. | Timeline; Evidence record; Review with actions | Incident response
`],
[{ id: "grc-analyst", kind: "role", title: "Security Compliance & Privacy Analyst", area: "security", tagline: "Turn laws and standards into controls people really follow.", keywords: ["grc", "compliance", "risk", "privacy", "gdpr", "iso 27001", "audit", "data protection"], courseTopics: ["Security"], related: ["cyber-security", "soc-analyst", "business-analyst", "cloud-engineer"] }, `
## Foundations | Learn what is being protected, and why. | List the five most valuable kinds of data in your university.
- @cia
- @threat-modeling
- @authz
- Governance, risk and compliance | How the three parts support each other. | nist:projects/risk-management/about-rmf
## Risk | Compare risks in the same way every time. | Build a risk register with ten entries.
- Risk assessment | Threats, likelihood, impact and response. | nist:pubs/sp/800/30/r1/final
- Risk management framework | A repeatable cycle from preparing to monitoring. | nist:pubs/sp/800/37/r2/final
- Supplier risk | Risks that come with other companies. | nist:pubs/sp/800/161/r1/upd1/final
## Frameworks and controls | Choose controls with a reason. | Compare one organisation with the NIST CSF.
- NIST Cybersecurity Framework | Govern, identify, protect, detect, respond and recover. | nistgov:cyberframework
- Security control catalogue | Controls you can select and test. | nist:pubs/sp/800/53/r5/upd1/final
- ISO 27001 | What a certified security management system means. | iso:standard/27001
- Performance goals | A short list of protections to start with. | cisa:cybersecurity-performance-goals-cpgs
## Privacy | Handle personal data lawfully. | Write a clear privacy notice for a student app.
- GDPR text | The regulation itself, article by article. | eurlex:eli/reg/2016/679/oj/eng
- Data protection in practice | Duties explained for organisations. | ec:law/law-topic/data-protection_en
- Guide for small organisations | Practical advice from the EU regulators themselves. | edpb:sme_en
- NIST Privacy Framework | Manage privacy as a risk. | nistgov:privacy-framework
- Protecting personal information | Find it, limit it and secure it. | nist:pubs/sp/800/122/final
## Audit and improve | Prove that controls work. | Test three controls and keep the evidence.
- Assessing controls | Examine, interview and test. | nist:pubs/sp/800/53/a/r5/final
- Continuous monitoring | Notice when a control stops working. | nist:pubs/sp/800/137/final
- Security awareness | Training that changes behaviour. | nist:pubs/sp/800/50/r1/final
- Contingency planning | Keep working after a disaster. | nist:pubs/sp/800/34/r1/upd1/final
+ AI risk | Manage risks of AI systems. | nistgov:itl/ai-risk-management-framework
- @stakeholders
- @tech-writing
- @interviews
* Risk register | beginner | Assess the risks of a small organisation. | Ten risks; Same scale for all; Owner for each | Risk assessment
* Privacy review | intermediate | Review a real app you built for personal data. | Data map; Legal basis; Changes made | Privacy, GDPR
* Control assessment | advanced | Assess an organisation against the NIST CSF. | Evidence for each score; Gaps ranked; One-year plan | NIST CSF, Audit
`],
[{ id: "site-reliability-engineer", kind: "role", title: "Site Reliability Engineer", area: "cloud", tagline: "Keep services dependable with engineering, not heroics.", keywords: ["sre", "site reliability", "reliability engineer", "on-call", "observability", "platform engineer"], courseTopics: ["DevOps", "Linux", "Kubernetes"], related: ["devops", "cloud-engineer", "kubernetes", "linux", "backend"] }, `
## Foundations | Understand the system from the ground up. | Trace one request through every part of a small app.
- @linux
- @networking
- @dns
- @http
- @python
- @git
- What SRE is | Treat operations as a software problem. | sre:sre-book/introduction/
## Define reliability | Agree what good enough means. | Write an SLO for an app you use every day.
- Embracing risk | Why 100% is the wrong target. | sre:sre-book/embracing-risk/
- @slo
- Implementing SLOs | From user journeys to numbers. | sre:workbook/implementing-slos/
- Error budget policy | What happens when the budget is spent. | sre:workbook/error-budget-policy/
## Observe | See problems before users report them. | Build a dashboard of the four golden signals.
- @monitoring
- @logging
- @tracing
- Alerting on SLOs | Page people only for real pain. | sre:workbook/alerting-on-slos/
- Metrics queries | Ask Prometheus precise questions. | prom:prometheus/latest/querying/basics/
## Run | Make operations boring. | Automate one task you did by hand twice.
- @kubernetes
- @iac
- @ci-cd
- Eliminating toil | Find repeated manual work and remove it. | sre:sre-book/eliminating-toil/
- Release engineering | Safe, repeatable releases. | sre:sre-book/release-engineering/
- Canary releases | Try a change on a few users first. | sre:workbook/canarying-releases/
## Respond | Handle incidents calmly. | Practise an incident and write the review.
- Being on call | Healthy rotations and clear handovers. | sre:sre-book/being-on-call/
- @incidents
- Effective troubleshooting | Form a theory, test it, repeat. | sre:sre-book/effective-troubleshooting/
- Learning from failure | Reviews without blame that lead to action. | sre:sre-book/postmortem-culture/
## Scale | Survive growth and overload. | Load test an app and find its first limit.
- Handling overload | Degrade on purpose instead of falling over. | sre:sre-book/handling-overload/
- Cascading failures | How one failure becomes many. | sre:sre-book/addressing-cascading-failures/
- Capacity planning | Forecast before you run out. | sre:sre-book/software-engineering-in-sre/
- @load-balancing
- @caching
- @interviews
* Service dashboard | beginner | Monitor a small app you host. | Four golden signals; One useful alert; Runbook | Monitoring
* SLO report | intermediate | Define and track SLOs for a real service. | User journeys; Error budget; Monthly report | SLO, Prometheus
* Failure day | advanced | Break a test system on purpose and recover it. | Written hypothesis; Recovery time measured; Review with actions | Incident response, Kubernetes
`],
[{ id: "business-analyst", kind: "role", title: "Business Analyst", area: "product", tagline: "Find the real problem and describe a solution everyone understands.", keywords: ["business analyst", "business analysis", "requirements", "process improvement", "systems analyst"], courseTopics: ["Software Engineering", "SQL"], related: ["product-manager", "data-analyst", "excel", "sql", "bi-analyst"] }, `
## Understand the need | Look for the problem before the solution. | Interview one person about a task that frustrates them.
- @stakeholders
- Talking to users | Ask open questions and listen. | atl:team-playbook/plays/customer-interview
- Root causes | Ask why until you reach something you can change. | atl:team-playbook/plays/5-whys
- Problem framing | Agree on the problem in writing. | atl:team-playbook/plays/problem-framing
## Requirements | Write needs that can be tested. | Turn an interview into ten clear requirements.
- Requirements documents | Goals, scope, assumptions and open questions. | atl:agile/product-management/requirements
- @user-stories
- Acceptance criteria | Agree what done means. | atl:work-management/project-management/acceptance-criteria
- Prioritisation | Choose what matters most first. | atl:agile/product-management/prioritization-framework
- Product backlog | One ordered list of work. | scrumorg:resources/what-is-a-product-backlog
## Model the work | Make a process visible. | Draw how a student registers for a course today.
- Process maps | Show steps, decisions and hand-offs. | atl:work-management/project-management/process-mapping
- BPMN | The standard notation for business processes. | omg:spec/BPMN/2.0.2/About-BPMN
- UML | Standard diagrams for systems and use cases. | omg:spec/UML/2.5.1/About-UML
- Data models | Entities and how they relate. | ms:power-bi/guidance/star-schema
## Use data | Support the case with numbers. | Answer one business question with a query and a chart.
- @spreadsheets
- @sql
- @statistics
- @data-viz
- @dashboards
## Deliver with the team | Stay involved until the value is real. | Write a one-page change plan.
- @agile
- @estimation
- User acceptance testing | Let users confirm it solves the problem. | ms:dynamics365/guidance/implementation-guide/testing-strategy
- Measuring results | Check whether the change helped. | atl:agile/project-management/metrics
- @tech-writing
- @interviews
* Process improvement | beginner | Map and improve one process at your university. | Current map; Causes; Improved map | Process mapping
* Requirements pack | intermediate | Specify a small app for a real person. | Interview notes; Stories with criteria; Priorities explained | Requirements
* Business case | advanced | Recommend a change backed by data. | Options compared; Costs and benefits; Measures of success | SQL, Analysis
`],
[{ id: "azure", kind: "skill", title: "Microsoft Azure", area: "cloud", tagline: "Build, secure and pay for services on Microsoft's cloud.", keywords: ["azure", "microsoft azure", "az-900", "az-104", "entra"], courseTopics: ["Azure", "Cloud Computing"], related: ["cloud-engineer", "aws", "google-cloud", "terraform", "csharp"] }, `
## Start safely | Know the ideas and control the cost. | Create a budget alert before anything else.
- @cloud-basics
- Resource groups and subscriptions | How Azure organises and manages what you create. | ms:azure/azure-resource-manager/management/overview
- Free account limits | What is free, and for how long. | ms:azure/cost-management-billing/manage/avoid-charges-free-account
- Budgets and cost alerts | Notice spending early. | ms:azure/cost-management-billing/costs/tutorial-acm-create-budgets
- Azure CLI | Manage resources from a terminal. | ms:cli/azure/get-started-with-azure-cli
## Identity | Decide who can do what. | Give a teammate read-only access to one group.
- Microsoft Entra ID | Accounts, groups and sign-in. | ms:entra/fundamentals/what-is-entra
- Role-based access control | Grant the least access that works. | ms:azure/role-based-access-control/overview
- Managed identities | Let services sign in without passwords. | ms:entra/identity/managed-identities-azure-resources/overview
- Key Vault | Store secrets, keys and certificates. | ms:azure/key-vault/general/overview
## Compute and networks | Run something reachable. | Publish a small web app.
- Virtual machines | Servers you control. | ms:azure/virtual-machines/overview
- App Service | Host web apps without managing servers. | ms:azure/app-service/overview
- Azure Functions | Run code when something happens. | ms:azure/azure-functions/functions-overview
- Container Apps | Run containers without a cluster. | ms:azure/container-apps/overview
- Virtual networks | Private addresses, subnets and rules. | ms:azure/virtual-network/virtual-networks-overview
+ Azure Kubernetes Service | Managed Kubernetes. | ms:azure/aks/what-is-aks, map:kubernetes
## Data | Store it in the right place. | Connect the web app to a database.
- Blob Storage | Files and objects. | ms:azure/storage/blobs/storage-blobs-introduction
- Azure SQL Database | Managed relational data. | ms:azure/azure-sql/database/sql-database-paas-overview
+ Cosmos DB | Globally distributed document data. | ms:azure/cosmos-db/overview
## Operate | Keep it healthy and repeatable. | Rebuild your environment from code.
- Bicep | Describe Azure resources in files. | ms:azure/azure-resource-manager/bicep/overview
- Azure Monitor | Metrics, logs and alerts. | ms:azure/azure-monitor/fundamentals/overview
- Backup | Recover deleted or damaged data. | ms:azure/backup/backup-overview
- Defender for Cloud | Find weak settings. | ms:azure/defender-for-cloud/defender-for-cloud-introduction
- Well-Architected Framework | Review a design on five pillars. | ms:azure/well-architected/what-is-well-architected-framework
* Hosted web app | beginner | Publish an app with HTTPS. | Budget alert; No secrets in code; Logs on | App Service
* Event-driven service | intermediate | Process uploads automatically. | Managed identity; Retries; Alerts | Functions, Blob Storage
* Environment from code | advanced | Create a complete environment with Bicep. | Private network; Preview before deploy; Cost estimate | Bicep, Networking
`],
[{ id: "google-cloud", kind: "skill", title: "Google Cloud", area: "cloud", tagline: "Use Google's cloud for apps, data and containers.", keywords: ["google cloud", "gcp", "bigquery", "cloud run", "gke"], courseTopics: ["GCP", "Cloud Computing"], related: ["cloud-engineer", "aws", "azure", "data-engineer", "kubernetes"] }, `
## Start safely | Know the ideas and control the cost. | Create a budget before your first resource.
- @cloud-basics
- Google Cloud overview | Projects, regions, zones and ways to work. | gdocs:docs/overview
- Free tier | What stays free every month. | gdocs:free/docs/free-cloud-features
- Budgets and alerts | Notice spending early. | gdocs:billing/docs/how-to/budgets
- gcloud CLI | Manage resources from a terminal. | gdocs:sdk/gcloud
## Identity | Decide who can do what. | Replace a broad role with a narrow one.
- Google Cloud IAM | Principals, roles and policies. | gdocs:iam/docs/overview
- Service accounts | Identities for software. | gdocs:iam/docs/service-account-overview
- Secret Manager | Keep passwords and keys out of code. | gdocs:secret-manager/docs/overview
## Run apps | Put something online. | Deploy a container that answers requests.
- Compute Engine | Virtual machines. | gdocs:compute/docs/overview
- Cloud Run | Run containers that scale to zero. | gdocs:run/docs/overview/what-is-cloud-run
- Google Kubernetes Engine | Managed Kubernetes. | gdocs:kubernetes-engine/docs/concepts/kubernetes-engine-overview, map:kubernetes
- VPC networks | Private networks and firewall rules. | gdocs:vpc/docs/overview
- Pub/Sub | Messages between services. | gdocs:pubsub/docs/overview
## Data | Store and analyse. | Query a public dataset in BigQuery.
- Cloud Storage | Files and objects. | gdocs:storage/docs/introduction
- Cloud SQL | Managed relational databases. | gdocs:sql/docs/introduction
- BigQuery | Analyse large data with SQL. | gdocs:bigquery/docs/introduction, map:sql
+ Firestore | Document data for apps. | gdocs:firestore/native/docs/overview
## Operate | Keep it healthy. | Alert on a real user problem.
- Cloud Monitoring | Metrics, dashboards and alerts. | gdocs:monitoring/docs/monitoring-overview
- Cloud Logging | Search and keep logs. | gdocs:logging/docs/overview
- Cloud Build | Build and test on every change. | gdocs:build/docs/overview
- @iac
- Google Cloud Well-Architected Framework | Review security, cost and reliability. | gdocs:architecture/framework
* Container on the web | beginner | Deploy an app to Cloud Run. | Budget; Narrow service account; Logs | Cloud Run
* Public data report | intermediate | Analyse a public dataset. | Query cost checked; Saved queries; Clear chart | BigQuery, SQL
* Data pipeline | advanced | Move events from Pub/Sub into BigQuery. | Retries; Alerts; Infrastructure as code | Pub/Sub, BigQuery
`],
[{ id: "statistics-for-data", kind: "skill", title: "Statistics for Data", area: "data", tagline: "Reason about data and uncertainty without fooling yourself.", keywords: ["statistics", "statistical analysis", "probability", "hypothesis testing", "regression"], courseTopics: ["Data Science"], related: ["data-analyst", "data-scientist", "python", "r-programming", "machine-learning"] }, `
## Describe | Summarise data honestly. | Describe one dataset with three numbers and one chart.
- Types of data | Categories, counts and measurements. | ka:math/statistics-probability/analyzing-categorical-data
- Centre and spread | Mean, median, deviation and quartiles. | ka:math/statistics-probability/summarizing-quantitative-data
- Exploring data | Look before you calculate. | nisth:eda/eda.htm
- Correlation | Two things moving together, and its limits. | ka:math/statistics-probability/describing-relationships-quantitative-data
## Probability | Put numbers on uncertainty. | Simulate a thousand coin flips and compare with theory.
- @probability
- Seeing probability | Play with chance, visually. | seeing:basic-probability/index.html
- Random variables | Expected value and variance. | ka:math/statistics-probability/random-variables-stats-library
- Common distributions | Normal, binomial, Poisson and more. | nisth:eda/section3/eda366.htm
## From sample to population | Say how sure you are. | Give an estimate with a confidence interval.
- Sampling and study design | Where bias comes from. | ka:math/statistics-probability/designing-studies
- Sampling distributions | Why averages behave so well. | ka:math/statistics-probability/sampling-distributions-library
- Confidence intervals | A range instead of one number. | ka:math/statistics-probability/confidence-intervals-one-sample
- Hypothesis tests | What a p-value does and does not say. | ka:math/statistics-probability/significance-tests-one-sample
- Comparing groups | Two samples and paired data. | ka:math/statistics-probability/significance-tests-confidence-intervals-two-samples
+ Analysis of variance | Compare more than two groups. | ka:math/statistics-probability/analysis-of-variance-anova-library
## Model | Explain and predict. | Fit a line and check what it misses.
- Linear regression | Fit, read and check a line. | nisth:pmd/pmd.htm
- Checking a model | Residuals show what is wrong. | nisth:pmd/section4/pmd44.htm
- Statistics in Python | Run tests with SciPy. | scipy:doc/scipy/tutorial/stats.html
+ University course | Full lectures and exams from MIT. | ocw:18-05-introduction-to-probability-and-statistics-spring-2022/
## Decide | Use evidence well. | Explain a result to someone who dislikes maths.
- @ab-testing
- @data-viz
- Designed experiments | Learn more from fewer trials. | nisth:pri/pri.htm
* Survey summary | beginner | Collect and describe thirty answers. | Honest chart; Centre and spread; Limits stated | Statistics
* Does it differ | intermediate | Compare two groups with a test. | Question first; Interval reported; Assumptions checked | Hypothesis testing, Python
* Prediction study | advanced | Build and criticise a regression model. | Residual plots; Tested on new data; Plain conclusion | Regression
`],
[{ id: "excel", kind: "skill", title: "Microsoft Excel", area: "data", tagline: "Clean, analyse and present data in the tool every office uses.", keywords: ["excel", "microsoft excel", "spreadsheets", "pivot tables", "power query"], courseTopics: ["Data Science"], related: ["data-analyst", "power-bi", "sql", "business-analyst", "bi-analyst"] }, `
## Basics | Keep data tidy from the start. | Turn a messy list into a proper table.
- Formulas | Calculate with cells instead of typing results. | excelhelp:get-started/overview-of-formulas-in-excel
- Relative and absolute references | Copy formulas without breaking them. | excelhelp:switch-between-relative-absolute-and-mixed-references
- Excel tables | Ranges that grow with your data. | excelhelp:overview-of-excel-tables
- Sort and filter | Find what matters. | excelhelp:get-started/filter-data-in-a-range-or-table-in-excel
- Data validation | Stop wrong entries. | excelhelp:get-started/apply-data-validation-to-cells
## Functions | Answer questions with formulas. | Build a sheet that grades a class.
- IF and conditions | Choose a result by a rule. | excelhelp:functions/if-function
- SUMIFS and COUNTIFS | Add and count by several conditions. | excelhelp:functions/sumifs-function
- XLOOKUP | Bring in matching data. | excelhelp:functions/xlookup-function
+ INDEX and MATCH | Lookups that work in older versions. | excelhelp:functions/index-function
- Dynamic arrays | One formula that fills many cells. | excelhelp:dynamic-array-formulas-and-spilled-array-behavior
## Analyse | Summarise thousands of rows. | Find three facts in a public dataset.
- PivotTables | Group and total in seconds. | excelhelp:get-started/create-a-pivottable-to-analyze-worksheet-data
- Conditional formatting | Let patterns stand out. | excelhelp:use-conditional-formatting-to-highlight-information-in-excel
- Charts | Pick and build a clear chart. | excelhelp:get-started/create-a-chart-from-start-to-finish
- @data-viz
- @statistics
## Automate | Stop repeating yourself. | Refresh a monthly report with one click.
- Power Query | Import and clean data in repeatable steps. | ms:power-query/power-query-what-is-power-query
- Office Scripts | Record and edit actions. | ms:office/dev/scripts/overview/excel
+ Python in Excel | Run Python inside a cell. | excelhelp:python/introduction-to-python-in-excel
- Moving to Power BI | When a workbook is no longer enough. | ms:power-bi/fundamentals/power-bi-overview, map:power-bi
* Personal budget | beginner | Track income and spending. | Table; Validation; One chart | Excel
* Sales report | intermediate | Summarise a public sales dataset. | PivotTable; Lookups; Three findings | PivotTables
* Self-updating report | advanced | Build a report that refreshes itself. | Power Query steps; Checks for bad data; One-page view | Power Query
`]
];
