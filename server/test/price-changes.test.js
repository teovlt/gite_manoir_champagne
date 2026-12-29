import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRICE_CHANGES, withChanges } from "../src/price-changes.js";
import { normalizePricing, quoteStay } from "../src/pricing.js";
import { pricing } from "./helpers.js";

const shared = JSON.parse(readFileSync(new URL("../../shared/pricing.json", import.meta.url), "utf8"));

describe("withChanges", () => {
  it("changes only the prices asked for", () => {
    const current = pricing();
    const { input, lines, missing } = withChanges(current, {
      formulas: { semaine: { basse: 705 }, weekend: { basse: 380, haute: 500 } },
      extras: { draps: 12, menage: 95 },
    });
    expect(missing).toEqual([]);
    expect(lines).toEqual(["Semaine (Basse saison) 700 € → 705 €", "Week-end (Haute saison) — → 500 €", "draps 10 → 12 €"]);
    const { value } = normalizePricing(input, current);
    expect(value.seasons).toEqual(current.seasons);
    expect(value.formulas[0].prices).toEqual({ basse: 705, haute: 1400 });
    expect(current).toEqual(pricing());
    expect(withChanges(value, { formulas: { semaine: { basse: 705 } }, extras: { draps: 12 } }).lines).toEqual([]);
  });

  it("says what the list does not have", () => {
    const changes = { formulas: { mois: { basse: 1 }, semaine: { paques: 1 } }, extras: { sauna: 1 } };
    expect(withChanges(pricing(), changes).missing).toEqual(["mois / basse", "semaine / paques", "sauna"]);
  });
});

it("the default list already has the new prices, and Christmas as before", () => {
  expect(withChanges(shared, PRICE_CHANGES)).toMatchObject({ lines: [], missing: [] });
  const total = (from, to) => quoteStay(shared, from, to).total;
  expect(total("2027-01-09", "2027-01-16")).toBe(705);
  expect(total("2027-09-11", "2027-09-18")).toBe(890);
  expect(total("2027-07-10", "2027-07-17")).toBe(1399);
  expect(total("2027-05-14", "2027-05-17")).toBe(720);
  expect(total("2027-12-18", "2027-12-25")).toBe(1380);
});
