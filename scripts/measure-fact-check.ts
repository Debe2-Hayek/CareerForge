// Measures the Application agent's fact check on the labelled sentences in check-cases.ts.
//   node --env-file=.env --import tsx scripts/measure-fact-check.ts [--ai]     (--ai makes about 36 real AI calls)
import { createHash } from "node:crypto";
import { completeJson, providerFromEnv } from "@/lib/ai/provider";
import { judgeRequest, judgeSchema } from "@/lib/application-agent/agents";
import { problemWith, SHARES } from "@/lib/application-agent/check";
import { checkGroups } from "@/lib/application-agent/check-cases";

const cases = checkGroups.flatMap((group, g) => group.rows.map(([ok, section, facts, text], i) => ({ g, i, set: group.set, ok, section, facts: facts.split(" ").filter(Boolean), text })));
type Case = (typeof cases)[number];
const byCode = (item: Case, shares = SHARES) => problemWith(item.text, item.facts, item.section, { ...checkGroups[item.g], shares }) === null;
function report(name: string, passes: (item: Case) => boolean) {
  for (const set of ["tune", "test"] as const) {
    const list = cases.filter(item => item.set === set), bad = list.filter(item => !item.ok), good = list.filter(item => item.ok);
    console.log(`${name.padEnd(34)} ${set}  false sentences caught ${bad.filter(item => !passes(item)).length}/${bad.length}   true sentences kept ${good.filter(passes).length}/${good.length}`);
  }
}
async function main() {
  report("word check, now", item => byCode(item));
  for (const share of [0, 0.2, 0.3, 0.6]) report(`word check, all shares ${share}`, item => byCode(item, { highlights: share, summary: share, letter: share }));
  if (!process.argv.includes("--ai")) return;
  const provider = providerFromEnv(process.env)?.provider;
  if (!provider) throw new Error("No AI key.");
  // Shuffled into batches of eight, as in a real draft: in list order the answers would follow a pattern.
  const rounds = await Promise.all([1, 2, 3].map(async seed => {
    const kept = checkGroups.map(() => new Map<number, boolean>());
    await Promise.all(checkGroups.map(async (group, g) => {
      const order = group.rows.map((_, i) => ({ i, key: createHash("sha256").update(`${seed} ${g} ${i}`).digest("hex") })).sort((x, y) => x.key < y.key ? -1 : 1).map(item => item.i);
      await Promise.all(Array.from({ length: Math.ceil(order.length / 8) }, (_, n) => order.slice(n * 8, n * 8 + 8)).map(async batch => {
        const { value } = await completeJson(provider, judgeSchema, judgeRequest(group.job, group.facts, batch.map(i => group.rows[i][3])));
        for (const item of value.sentences) kept[g].set(batch[Number(item.id.slice(1)) - 1], item.verdict);
      }));
    }));
    return kept;
  }));
  rounds.forEach((round, r) => {
    const ai = (item: Case) => round[item.g].get(item.i) === true;
    report(`meaning check, run ${r + 1}`, ai);
    report(`both, run ${r + 1}`, item => byCode(item) && ai(item));
  });
  for (const item of cases) {
    const votes = rounds.map(round => round[item.g].get(item.i) === true);
    if (item.set === "tune" && votes.some(vote => vote !== item.ok)) console.log(`${item.ok ? "TRUE " : "FALSE"} code:${byCode(item) ? "keep" : "drop"} ai:${votes.map(vote => vote ? "keep" : "drop").join(",")}  ${item.text}`);
  }
}
void main();
