// Puts the prices of price-changes.js in the database, as if typed in Admin › Tarifs. Everything else is kept.
// Usage: node src/set-prices.js           shows what would change, writes nothing
//        node src/set-prices.js --apply   writes it
import { client, col, connect, getSetting, logActivity, setSetting } from "./db.js";
import { PRICE_CHANGES, withChanges } from "./price-changes.js";
import { normalizePricing } from "./pricing.js";

const apply = process.argv.includes("--apply");

async function run() {
  const current = await getSetting("pricing");
  if (!current) throw new Error("aucune grille de tarifs en base : démarrez d'abord le site.");
  const { input, lines, missing } = withChanges(current, PRICE_CHANGES);
  if (missing.length)
    throw new Error(`introuvable dans la grille : ${missing.join(", ")}. Rien n'a été modifié, passez par Admin › Tarifs.`);
  if (!lines.length) return console.log("Les tarifs sont déjà à jour.");
  console.log(`${lines.length} changement(s) :\n${lines.map((l) => `  ${l}`).join("\n")}`);
  if (!apply) return console.log("\nRien n'a été écrit. Pour appliquer : node src/set-prices.js --apply");

  const { value, error } = normalizePricing(input, current);
  if (error) throw new Error(error);
  // The old list stays in the database, in case it has to come back.
  await setSetting("pricingBefore20261229", current);
  await setSetting("pricing", value);
  await logActivity("Script", `a modifié les tarifs : ${lines.join(", ")}`);
  console.log("\nTarifs enregistrés.");
}

await connect();
try {
  await run();
} catch (err) {
  console.error(`Erreur : ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
