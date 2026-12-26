import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Text to vector, on our own server. Uses the open model potion-base-2M (MIT), a table with one
 * 64-number vector per word piece: a text's vector is the average of its pieces. There is no
 * neural network to run, no outside service and no cost, and the question never leaves the server.
 */
const SIZE = 64, ROW = 4 + SIZE;
export type Embed = (text: string) => Float32Array;

export function loadEmbeddings(folder = join(process.cwd(), "src", "data", "assistant")): Embed {
  const table = readFileSync(join(folder, "embeddings.bin"));
  const vocabulary = new Map(readFileSync(join(folder, "vocabulary.txt"), "utf8").split(/\r?\n/).map((word, id) => [word, id]));
  if (table.length !== vocabulary.size * ROW) throw new Error("The assistant's embedding files do not match.");

  /** BERT word pieces: the longest known start of a word, then the longest known continuations. */
  function pieces(word: string): number[] {
    const out: number[] = [];
    for (let start = 0; start < word.length;) {
      let end = word.length, id: number | undefined;
      for (; end > start; end--) if ((id = vocabulary.get((start ? "##" : "") + word.slice(start, end))) !== undefined) break;
      if (id === undefined) return [];
      out.push(id);
      start = end;
    }
    return out;
  }
  return text => {
    const vector = new Float32Array(SIZE);
    for (const word of text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []) {
      if (word.length > 60) continue;
      for (const id of pieces(word)) {
        const at = id * ROW, scale = table.readFloatLE(at);
        for (let i = 0; i < SIZE; i++) vector[i] += scale * table.readInt8(at + 4 + i);
      }
    }
    const length = Math.hypot(...vector) || 1;
    return vector.map(value => value / length);
  };
}
let shared: Embed | null | undefined;
/** Loaded once per server; null when the files cannot be read, so callers can do without. */
export function sharedEmbeddings(): Embed | null {
  if (shared !== undefined) return shared;
  try { shared = loadEmbeddings(); }
  catch (error) { shared = null; console.error("Meaning-based search is off:", error instanceof Error ? error.message : "unknown error"); }
  return shared;
}
export const similarity = (a: Float32Array, b: Float32Array) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i] * b[i]; return sum; };
