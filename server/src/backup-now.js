// Sends a backup right away (same e-mail as the nightly one: everything, photos included, encrypted).
// Usage: pnpm backup:now  (in the container: node src/backup-now.js)
import { client, connect } from "./db.js";
import { backupConfigError, runBackup } from "./backup.js";

const error = backupConfigError();
if (error) {
  console.error(error);
  process.exit(1);
}
await connect();
try {
  await runBackup({ trigger: "manual", by: "backup-now.js" });
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
