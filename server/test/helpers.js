import { readFileSync } from "node:fs";
import JSZip from "jszip";

const shared = (name) => JSON.parse(readFileSync(new URL(`../../shared/${name}.json`, import.meta.url), "utf8"));

/** Fresh copies of the default data, free to be changed by a test. */
export const contractDefaults = () => shared("contract");
export const site = { address: "1 rue du Test, 50190 Millières", phone: "02 00 00 00 00" };

/** Price list of the tests, apart from shared/pricing.json so that a new price breaks nothing here. */
const name = (fr, en, de) => ({ fr, en, de });
export const pricing = () => ({
  formulas: [
    { id: "semaine", name: name("Semaine", "Week", "Woche"), nights: 7, prices: { basse: 700, haute: 1400 } },
    { id: "weekend", name: name("Week-end", "Weekend", "Wochenende"), nights: 2, prices: { basse: 380, haute: null } },
  ],
  seasons: [
    {
      id: "basse",
      name: name("Basse saison", "Low season", "Nebensaison"),
      ranges: [{ from: "09-01", to: "06-30" }],
      note: name("", "", ""),
    },
    {
      id: "haute",
      name: name("Haute saison", "High season", "Hochsaison"),
      ranges: [{ from: "07-01", to: "08-31" }],
      note: name("", "", ""),
    },
  ],
  extras: [
    ["menage", 95],
    ["taxe", 1.1],
    ["personne-sup", 15],
    ["chauffage-semaine", 85],
    ["chauffage-weekend", 40],
    ["draps", 10],
    ["serviettes", 5],
    ["spa", 130, "Spa · 2 nuits"],
    ["spa-3-nuits", 155, "Spa · 3 nuits"],
    ["spa-semaine", 200, "Spa · semaine"],
    ["spa-2-semaines", 350, "Spa · 2 semaines"],
    ["cheval", 15],
    ["borne", 15],
  ].map(([id, price, label = id]) => ({ id, price, label: { fr: label, en: "", de: "" } })),
});

/** Visible text of a .docx: one line per paragraph, then the footer. */
export async function docxText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const parts = ["word/document.xml", ...Object.keys(zip.files).filter((f) => /^word\/footer\d+\.xml$/.test(f))];
  const xml = (await Promise.all(parts.map((f) => zip.file(f).async("string")))).join("");
  return xml
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}
