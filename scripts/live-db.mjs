import { Client, escapeIdentifier } from "pg";

const LOST = /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|Connection terminated|not queryable|connection error/i;

/**
 * The database connection of the signed-in tests. A connection that drops in the middle must not crash a test, because then its
 * temporary accounts stay behind and disturb the next tests. It connects again and repeats the one question that got lost. Never between begin and commit or rollback: there a repeat would make a trial change permanent.
 */
export function liveDb(options, create = settings => new Client(settings)) {
  let client, inTransaction = false;
  const open = async () => {
    client = create(options);
    client.on("error", () => { /* the next question notices and connects again */ });
    await client.connect();
  };
  return {
    connect: open,
    escapeIdentifier,
    async query(...args) {
      const word = /^\s*(begin|commit|rollback)\b/i.exec(typeof args[0] === "string" ? args[0] : "")?.[1].toLowerCase();
      try {
        const answer = await client.query(...args);
        if (word) inTransaction = word === "begin";
        return answer;
      } catch (error) {
        if (!LOST.test(`${error.code ?? ""} ${error.message}`)) throw error;
        await client.end().catch(() => {});
        await open();
        if (inTransaction) { inTransaction = false; throw error; }
        return client.query(...args);
      }
    },
    end: async () => { await client?.end(); }
  };
}
