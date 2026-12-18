// Restores an encrypted backup (.cvbk) e-mailed by backup.js. Only possible here, on the server.
// Usage: pnpm backup:restore [--with-users] <manoir-champagne-2026-12-18.cvbk>
//   (in the container: node --env-file-if-exists=.env src/restore.js <fichier>)
// Needs MONGODB_URI (target database) and BACKUP_ENCRYPTION_KEY (the key the backup was made with).
//   - every collection of the file replaces the current one, accounts excepted unless --with-users;
//   - photos are added or replaced one by one, without removing the others;
//   - sessions, sign-in log and maintenance state are never overwritten.
// The current database is first saved next to the file (avant-restauration-….cvbk), to undo it.
import fs from "node:fs";
import path from "node:path";
import { client, connect } from "./db.js";
import { createArchive, decryptArchive, restoreArchive } from "./backup.js";

const args = process.argv.slice(2);
const keepUsers = !args.includes("--with-users");
const [file] = args.filter((a) => !a.startsWith("--"));
const key = process.env.BACKUP_ENCRYPTION_KEY;
if (!file || !key) {
  console.error("Usage : pnpm backup:restore [--with-users] <fichier.cvbk>  (MONGODB_URI et BACKUP_ENCRYPTION_KEY doivent être définies)");
  process.exit(1);
}

try {
  const encrypted = fs.readFileSync(file);
  decryptArchive(encrypted, key); // wrong key or damaged file: stop before touching anything
  await connect();
  const before = await createArchive(key);
  const undo = path.join(path.dirname(path.resolve(file)), `avant-restauration-${new Date().toISOString().replace(/[:.]/g, "-")}.cvbk`);
  fs.writeFileSync(undo, before.encrypted);
  console.log(`État actuel sauvegardé dans ${undo}`);

  for (const r of await restoreArchive(encrypted, { keepUsers, hexKey: key })) {
    console.log(`${r.name} : ${r.count} document(s)${r.skipped ? " (ignoré)" : r.mode === "merge" ? " (ajoutés)" : ""}`);
  }
  console.log("Restauration terminée.");
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
