// Turns the open model minishlab/potion-base-2M (MIT) into the two small files the assistant's
// search reads. Only needed to change the model; the results are committed.
//   Download model.safetensors and tokenizer.json from
//   https://huggingface.co/minishlab/potion-base-2M (revision 389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da)
//   node scripts/build-assistant-embeddings.mjs <download folder>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("Give the folder with model.safetensors and tokenizer.json.");
const file = readFileSync(join(source, "model.safetensors"));
const headerLength = Number(file.readBigUInt64LE(0));
const { dtype, shape: [rows, size], data_offsets: [start] } = JSON.parse(file.subarray(8, 8 + headerLength).toString()).embeddings;
const words = Object.entries(JSON.parse(readFileSync(join(source, "tokenizer.json"), "utf8")).model.vocab).sort((a, b) => a[1] - b[1]);
if (dtype !== "F32" || words.length !== rows || words.some(([, id], i) => id !== i)) throw new Error("Unexpected model layout.");

// Per word: one 32-bit scale, then `size` signed bytes. A quarter of the original size.
const out = Buffer.alloc(rows * (4 + size));
for (let row = 0; row < rows; row++) {
  const values = Array.from({ length: size }, (_, i) => file.readFloatLE(8 + headerLength + start + (row * size + i) * 4));
  const scale = Math.max(...values.map(Math.abs)) / 127 || 1;
  out.writeFloatLE(scale, row * (4 + size));
  values.forEach((value, i) => out.writeInt8(Math.round(value / scale), row * (4 + size) + 4 + i));
}
writeFileSync("src/data/assistant/embeddings.bin", out);
writeFileSync("src/data/assistant/vocabulary.txt", words.map(([word]) => word).join("\n"));
console.log(`${rows} words x ${size}, ${(out.length / 1e6).toFixed(1)} MB`);
