/**
 * Skills an admin added, beside the ones the code knows. The list is the same for everyone, so one copy per server is enough:
 * readTaxonomy and the job import fill it before they match anything. Safe in the browser.
 */
export type AddedSkill = { name: string; spellings: string[] };
let list: AddedSkill[] = [];
export function setAddedSkills(skills: AddedSkill[]) { list = skills; }
export const addedSkills = (): readonly AddedSkill[] => list;

const patterns = new Map<string, RegExp>();
/** The name or a spelling as whole words, whatever signs it contains. The database uses the same rule (careerforge_internal.whole_words). */
function patternOf({ name, spellings }: AddedSkill) {
  const words = [name, ...spellings].map(word => word.trim().replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&").replace(/\s+/g, "\\s+")).join("|");
  if (!patterns.has(words)) patterns.set(words, new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, "iu"));
  return patterns.get(words)!;
}
export const detectAdded = (text: string, skills: readonly AddedSkill[] = list) => skills.filter(skill => patternOf(skill).test(text)).map(skill => skill.name);
