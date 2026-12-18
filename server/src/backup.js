import crypto from "node:crypto";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { BSON } from "mongodb";
import { config } from "./config.js";
import { client, col, getSetting, setSetting } from "./db.js";
import { send } from "./mail.js";
import { renderHtml } from "./mail-html.js";

/**
 * Backup of the whole database (photos included: they live in GridFS), as one encrypted .cvbk file
 * e-mailed to BACKUP_DB_MAIL every night. It holds the clients' data and the accounts' password
 * hashes, so it is always encrypted (AES-256-GCM with BACKUP_ENCRYPTION_KEY) before leaving the server.
 *
 * Format: "CVBK1" | IV (12 bytes) | auth tag (16 bytes) | ciphertext of gzip(NDJSON lines `{ collection, document }`,
 * plus one `{ collection }` line per collection so that empty ones are known too)
 * Documents are canonical Extended JSON, so ObjectId, Date and Binary (photo chunks) survive the round trip.
 *
 * Restoring is only possible on the server: `pnpm backup:restore <fichier.cvbk>` (src/restore.js).
 */

const { EJSON } = BSON;
const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

const MAGIC = Buffer.from("CVBK1");
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
/** Resend refuses e-mails over 40 MB once base64-encoded (+33 %). */
export const MAX_ARCHIVE_BYTES = 28 * 1024 * 1024;

/**
 * Never saved nor restored: open sessions and the sign-in log (a restore must not bring back a revoked
 * session nor erase traces), the backup history, and the restore points of the former admin restore.
 */
const EXCLUDED = ["sessions", "logins", "backups", "restorepoints.files", "restorepoints.chunks"];
/** Settings that describe the server's current state, kept as they are when a backup is restored. */
const KEPT_SETTINGS = ["maintenance", "adminAccess", "backupLastDate"];
const CHECK_MS = 15 * 60 * 1000;

const db = () => client.db(config.mongoDb);

/** Short name of the site, used in the file name and the subject: manoir-champagne. */
export const siteName = () => config.backup?.name ?? new URL(config.publicUrl).hostname.replace(/^www\./, "").split(".")[0];

const day = (d) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const parisHour = (d) => Number(d.toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }));
export const archiveFilename = (now = new Date()) => `${siteName()}-${day(now)}.cvbk`;
const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} Mo`;
const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------------------------------------------------------------- encryption

function parseKey(hexKey = config.backup?.key) {
  const key = Buffer.from(hexKey ?? "", "hex");
  if (key.length !== 32) throw new Error("BACKUP_ENCRYPTION_KEY doit faire 64 caractères hexadécimaux (openssl rand -hex 32).");
  return key;
}

export function encryptArchive(plain, hexKey) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", parseKey(hexKey), iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

/** Throws when the key is wrong or the file was altered (authenticated encryption). */
export function decryptArchive(encrypted, hexKey) {
  if (!encrypted.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Ce fichier n'est pas une sauvegarde .cvbk.");
  const iv = encrypted.subarray(MAGIC.length, MAGIC.length + IV_LENGTH);
  const tag = encrypted.subarray(MAGIC.length + IV_LENGTH, MAGIC.length + IV_LENGTH + TAG_LENGTH);
  const decipher = crypto.createDecipheriv("aes-256-gcm", parseKey(hexKey), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(encrypted.subarray(MAGIC.length + IV_LENGTH + TAG_LENGTH)), decipher.final()]);
  } catch {
    throw new Error("Impossible de déchiffrer la sauvegarde : mauvaise clé ou fichier abîmé.");
  }
}

// ---------------------------------------------------------------- export

/** Every document of every collection (photos included), as gzipped NDJSON held in memory. */
async function exportDatabase() {
  const names = (await db().listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  const lines = [];
  const counts = {};
  for (const name of names.filter((n) => !EXCLUDED.includes(n) && !n.startsWith("system.")).sort()) {
    // One line naming the collection, so that an empty one is emptied too on restore.
    lines.push(JSON.stringify({ collection: name }));
    counts[name] = 0;
    for await (const document of db().collection(name).find()) {
      lines.push(EJSON.stringify({ collection: name, document }, { relaxed: false }));
      counts[name]++;
    }
  }
  const documentCount = Object.values(counts).reduce((s, n) => s + n, 0);
  return { archive: await gzip(lines.join("\n")), counts, documentCount };
}

/** The encrypted .cvbk of the whole database. */
export async function createArchive(hexKey) {
  const { archive, counts, documentCount } = await exportDatabase();
  return { filename: archiveFilename(), encrypted: encryptArchive(archive, hexKey), counts, documentCount };
}

const logBackup = (entry) =>
  col.backups.insertOne({ at: new Date(), ...entry }).catch((err) => console.error("[backup] history:", err.message));

/** Why backups cannot be sent from this server, or null when they can. */
export function backupConfigError() {
  if (!config.backup) return "BACKUP_DB_MAIL n'est pas définie.";
  if (!config.backup.key) return "BACKUP_ENCRYPTION_KEY n'est pas définie : les sauvegardes ne partent jamais en clair.";
  try {
    parseKey();
  } catch (err) {
    return err.message;
  }
  if (!config.mail) return "L'envoi d'e-mails n'est pas configuré (RESEND_API_KEY).";
  return null;
}

/** A .cvbk to download from the developer space (restored on the server only). */
export async function backupFile(by) {
  const { filename, encrypted, counts } = await createArchive();
  await logBackup({ trigger: "download", kind: "full", by, ok: true, bytes: encrypted.length, counts });
  return { filename, buffer: encrypted };
}

/**
 * Exports, encrypts and e-mails the whole database to BACKUP_DB_MAIL, and records the run.
 * On failure, the error is recorded and e-mailed to the same address, then rethrown.
 */
export async function runBackup({ trigger = "auto", by = null, to = config.backup?.to } = {}) {
  const name = siteName();
  let exported;
  try {
    const error = backupConfigError();
    if (error) throw new Error(error);
    const { filename, encrypted, counts, documentCount } = await createArchive();
    exported = { bytes: encrypted.length, counts };
    if (encrypted.length > MAX_ARCHIVE_BYTES) throw new Error(`Sauvegarde trop lourde pour un e-mail (${mb(encrypted.length)}).`);

    const subject = `Sauvegarde du ${name} : ${filename}`;
    const text =
      `La sauvegarde est en pièce jointe : ${filename} (${mb(encrypted.length)}, ${documentCount} documents, photos comprises).\n\n` +
      `Elle est chiffrée avec BACKUP_ENCRYPTION_KEY. Pour la restaurer, sur le serveur :\n\n` +
      `pnpm backup:restore ${filename}\n`;
    await send({
      to,
      subject,
      text,
      html: renderHtml({
        subject,
        html:
          `<h2 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:normal;color:#2b2a25">Sauvegarde de la base de données</h2>` +
          `<p style="margin:0 0 16px">La sauvegarde est en pièce jointe : <strong>${escape(filename)}</strong> (${mb(encrypted.length)}, ${documentCount} documents, photos comprises).</p>` +
          `<p style="margin:0 0 16px">Elle est chiffrée avec BACKUP_ENCRYPTION_KEY. Pour la restaurer, sur le serveur :</p>` +
          `<p style="margin:0"><code style="font-family:Consolas,Menlo,monospace;font-size:13px">pnpm backup:restore ${escape(filename)}</code></p>`,
      }),
      attachments: [{ filename, content: encrypted.toString("base64") }],
      timeout: 120_000,
    });

    await logBackup({ trigger, kind: "full", by, to, ok: true, ...exported, filename });
    console.log(`[backup] ${filename} sent to ${to} (${mb(encrypted.length)})`);
  } catch (err) {
    await logBackup({ trigger, kind: "full", by, to, ok: false, ...exported, error: err.message });
    if (to && config.mail) {
      const subject = `Échec de la sauvegarde du ${name}`;
      const text = `La sauvegarde de la base n'a pas pu être envoyée :\n\n${err.message}\n`;
      await send({ to, subject, text, html: renderHtml({ subject, text }) }).catch((e) =>
        console.error("[backup] could not report the failure:", e.message),
      );
    }
    throw err;
  }
}

// ---------------------------------------------------------------- restore (server only, see restore.js)

/** Collections and documents of a .cvbk file. */
export async function readArchive(encrypted, hexKey) {
  const collections = {};
  for (const line of (await gunzip(decryptArchive(encrypted, hexKey))).toString("utf8").split("\n")) {
    if (!line) continue;
    const { collection, document } = EJSON.parse(line, { relaxed: false });
    collections[collection] ??= [];
    if (document) collections[collection].push(document);
  }
  return collections;
}

/**
 * Restores a backup: every collection of the file replaces the current one, except the photos
 * (uploads.*) which are added or replaced one by one, so that photos added since are kept.
 * keepUsers leaves the accounts as they are (default: a restore must not lock anybody out).
 */
export async function restoreArchive(encrypted, { keepUsers = true, hexKey } = {}) {
  const collections = await readArchive(encrypted, hexKey);
  const kept = await col.settings.find({ _id: { $in: KEPT_SETTINGS } }).toArray();
  const report = [];
  for (const [name, docs] of Object.entries(collections)) {
    if (EXCLUDED.includes(name) || name.startsWith("system.") || (keepUsers && name === "users")) {
      report.push({ name, count: docs.length, skipped: true });
      continue;
    }
    const collection = db().collection(name);
    const merge = name.startsWith("uploads.");
    if (!merge) await collection.deleteMany({});
    if (docs.length) {
      await collection.bulkWrite(
        docs.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })),
        { ordered: false },
      );
    }
    report.push({ name, count: docs.length, mode: merge ? "merge" : "replace" });
  }
  if (collections.settings && kept.length) {
    await col.settings.bulkWrite(kept.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })));
  }
  return report;
}

// ---------------------------------------------------------------- schedule

/**
 * Every day after BACKUP_HOUR (Paris time). The last date is kept in MongoDB, so a restart neither
 * skips nor repeats a backup, and a server that was down at that hour catches up when it comes back.
 */
export function startBackups() {
  if (!config.backup) return;
  const error = backupConfigError();
  if (error) return console.warn(`[backup] BACKUP_DB_MAIL is set but no backup will be sent: ${error}`);
  let running = false;
  // Up to 3 attempts a day: a lasting error (Resend refusing the e-mail…) must not send the data every 15 min.
  const failures = { date: null, count: 0 };
  const check = async () => {
    const now = new Date();
    if (running || parisHour(now) < config.backup.hour || (failures.date === day(now) && failures.count >= 3)) return;
    if ((await getSetting("backupLastDate", null)) === day(now)) return;
    running = true;
    try {
      await runBackup();
      await setSetting("backupLastDate", day(now));
    } catch (err) {
      failures.count = failures.date === day(now) ? failures.count + 1 : 1;
      failures.date = day(now);
      console.error(`[backup] failed (attempt ${failures.count}/3 today):`, err.message);
    } finally {
      running = false;
    }
  };
  check();
  setInterval(check, CHECK_MS).unref();
}

/** When the next automatic backup should leave (for the developer space). */
export async function backupSchedule() {
  if (!config.backup) return null;
  return {
    to: config.backup.to,
    hour: config.backup.hour,
    lastDate: await getSetting("backupLastDate", null),
    error: backupConfigError(),
  };
}
