import { crc32 } from "node:zlib";

export type ZipEntry = { name: string; body: Uint8Array };

/** A file name that is safe on Windows, macOS and Linux, in any language. */
export function safeFileName(name: string): string {
  const clean = name.normalize("NFC").replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, "-").replace(/^[.\s]+|[.\s]+$/g, "");
  const dot = clean.lastIndexOf(".");
  const extension = dot > 0 && clean.length - dot <= 6 ? clean.slice(dot) : "";
  return `${[...clean.slice(0, extension ? dot : undefined)].slice(0, 80).join("") || "file"}${extension}`;
}

/**
 * A ZIP written entry by entry, so only one file is in memory at a time. Entries are stored, not compressed: proof files are
 * PDFs and photos, which are compressed already. Fits this use (under 4 GB and 65,535 files), so no package is needed.
 */
export async function* zip(entries: AsyncIterable<ZipEntry>, date = new Date()): AsyncGenerator<Uint8Array> {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const directory: Buffer[] = [];
  let offset = 0;
  for await (const { name, body } of entries) {
    const label = Buffer.from(name, "utf8");
    // Shared by the local header and the directory: version, UTF-8 names, stored, time, checksum, sizes, name length, no extra field.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0); shared.writeUInt16LE(0x0800, 2); shared.writeUInt16LE(time, 6); shared.writeUInt16LE(day, 8);
    shared.writeUInt32LE(crc32(body), 10); shared.writeUInt32LE(body.byteLength, 14); shared.writeUInt32LE(body.byteLength, 18); shared.writeUInt16LE(label.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), shared, tail, label]));
    const head = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), shared, label]);
    yield head; yield body;
    offset += head.length + body.byteLength;
  }
  const list = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(directory.length, 8); end.writeUInt16LE(directory.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(offset, 16);
  yield Buffer.concat([list, end]);
}
