import { describe, expect, it } from "vitest";
import { MAX_SEASONS, normalizePricing, quoteStay, seasonOf, uncoveredDays, upgradeLegacy } from "../src/pricing.js";
import { pricing } from "./helpers.js";

const total = (from, to, list = pricing()) => quoteStay(list, from, to)?.total ?? null;

describe("quoteStay", () => {
  it.each([
    ["a week", "2027-07-10", "2027-07-17", 1400],
    ["two weeks", "2027-07-10", "2027-07-24", 2800],
    ["a formula of that length", "2027-03-05", "2027-03-07", 380],
    ["a week and a formula", "2027-03-05", "2027-03-14", 1080],
    ["a share of the week without a formula of that length", "2027-03-05", "2027-03-08", 300],
    ["a share of the week when the formula is not offered that season", "2027-07-10", "2027-07-12", 400],
    ["the season most nights fall in", "2027-06-29", "2027-07-06", 1400],
    ["the earliest season on a tie", "2027-06-30", "2027-07-02", 380],
    ["a stay over New Year", "2027-12-28", "2028-01-04", 700],
    ["a stay over 29 February", "2028-02-26", "2028-03-04", 700],
    ["the longest stay", "2027-01-04", "2027-05-04", 17 * 700 + 100],
  ])("prices %s", (_, from, to, expected) => expect(total(from, to)).toBe(expected));

  it.each([
    ["no date", undefined, undefined],
    ["no departure", "2027-07-10", null],
    ["a malformed date", "10/07/2027", "2027-07-17"],
    ["an impossible date", "2027-13-01", "2027-07-17"],
    ["the same day", "2027-07-10", "2027-07-10"],
    ["a departure before the arrival", "2027-07-10", "2027-07-09"],
    ["more than 120 nights", "2027-01-04", "2027-05-05"],
  ])("gives no price for %s", (_, from, to) => expect(quoteStay(pricing(), from, to)).toBeNull());

  it("gives no price rather than a wrong one when the list is incomplete", () => {
    expect(total("2027-07-10", "2027-07-17", null)).toBeNull();
    const hole = pricing();
    hole.seasons.pop();
    expect(total("2027-07-10", "2027-07-17", hole)).toBeNull();
    expect(total("2027-07-10", "2027-07-12", hole)).toBeNull();
    const noWeek = pricing();
    noWeek.formulas.shift();
    expect(total("2027-07-10", "2027-07-17", noWeek)).toBeNull();
    expect(total("2027-07-10", "2027-07-13", noWeek)).toBeNull();
  });

  it("asks the same price in every language", () => {
    const quotes = ["fr", "en", "de"].map((lang) => quoteStay(pricing(), "2027-07-10", "2027-07-27", lang));
    expect(quotes.map((q) => q.total)).toEqual([3400, 3400, 3400]);
    expect(quotes.map((q) => q.label)).toEqual([
      "2 × Semaine · Haute saison + 3 nuits (prorata semaine) · Haute saison",
      "2 × Week · High season + 3 nights (pro rata of a week) · High season",
      "2 × Woche · Hochsaison + 3 Nächte (anteilig Woche) · Hochsaison",
    ]);
  });

  it("writes one night in the singular, and falls back to French", () => {
    const label = (lang, list = pricing()) => quoteStay(list, "2027-07-10", "2027-07-11", lang).label;
    expect(label("fr")).toMatch(/^1 nuit \(/);
    expect(label("en")).toMatch(/^1 night \(/);
    expect(label("de")).toMatch(/^1 Nacht \(/);
    expect(label("es")).toBe(label("fr"));
    const unnamed = pricing();
    unnamed.seasons[1].name = undefined;
    expect(label("fr", unnamed)).toBe("1 nuit (prorata semaine) · ");
  });
});

describe("seasons", () => {
  it("finds the season of a night", () => {
    expect(seasonOf(pricing(), "2027-07-01").id).toBe("haute");
    expect(seasonOf(pricing(), "2027-12-31").id).toBe("basse");
    expect(seasonOf({ seasons: [] }, "2027-07-01")).toBeNull();
  });

  it("lists the days without a price", () => {
    expect(uncoveredDays(pricing().seasons)).toEqual([]);
    const seasons = pricing().seasons;
    seasons[1].ranges[0].to = "08-29";
    expect(uncoveredDays(seasons)).toEqual(["08-30", "08-31"]);
  });
});

describe("normalizePricing", () => {
  const error = (change) => {
    const input = pricing();
    change(input);
    return normalizePricing(input, pricing()).error;
  };

  it("keeps a valid list as it is", () => expect(normalizePricing(pricing(), pricing())).toEqual({ value: pricing() }));

  it("keeps the current prices when nothing is sent", () => {
    for (const input of [undefined, {}]) {
      const { value } = normalizePricing(input, pricing());
      expect(value.formulas).toEqual(pricing().formulas);
      expect(value.extras).toEqual(pricing().extras);
    }
  });

  it("keeps the name of a season sent without one", () => {
    const input = pricing();
    delete input.seasons[0].name;
    expect(normalizePricing(input, pricing()).value.seasons[0].name.fr).toBe("Basse saison");
  });

  it("reads the prices as they are typed", () => {
    const input = pricing();
    input.formulas[0].prices = { basse: "1 234,567", haute: " " };
    input.extras[1].price = "1,20";
    const { value } = normalizePricing(input, pricing());
    expect(value.formulas[0].prices).toEqual({ basse: 1234.57, haute: null });
    expect(value.extras[1].price).toBe(1.2);
  });

  it("adds a season, gives it a unique id and leaves its prices empty", () => {
    const input = pricing();
    input.seasons[0].ranges = [{ from: "09-01", to: "05-31" }];
    input.seasons.push({ id: "haute", name: { fr: "Juin" }, ranges: [{ from: "06-01", to: "06-15" }, { from: "", to: "" }, null] });
    input.seasons.push({ id: "Pas Valable !", name: { fr: "Fin juin" } });
    input.formulas = [];
    const { value } = normalizePricing(input, pricing());
    expect(value.seasons.map((s) => s.id)).toEqual(["basse", "haute", "haute-3", "saison-4"]);
    expect(value.seasons[2]).toEqual({
      id: "haute-3",
      name: { fr: "Juin", en: "", de: "" },
      ranges: [{ from: "06-01", to: "06-15" }],
      note: { fr: "", en: "", de: "" },
    });
    expect(value.formulas[0].prices).toEqual({ basse: 700, haute: 1400, "haute-3": null, "saison-4": null });
  });

  it("refuses what would give a wrong price", () => {
    expect(error((x) => (x.seasons = []))).toBe("Il faut au moins une saison.");
    expect(error((x) => (x.seasons = Array(MAX_SEASONS + 1).fill({})))).toBe("12 saisons au maximum.");
    expect(error((x) => (x.seasons[0].name = { fr: " " }))).toBe("La saison n° 1 n'a pas de nom (FR).");
    expect(error((x) => (x.seasons[1] = null))).toBe("La saison n° 2 n'a pas de nom (FR).");
    expect(error((x) => (x.seasons[0].ranges[0].to = "13-01"))).toBe("Dates invalides pour « Basse saison ».");
    expect(error((x) => (x.seasons[0].ranges[0].from = "1er mai"))).toBe("Dates invalides pour « Basse saison ».");
    for (const price of [-1, 100000, "cent"])
      expect(error((x) => (x.formulas[0].prices.haute = price))).toBe("Prix invalide : Semaine, Haute saison.");
    expect(error((x) => (x.extras[0].price = ""))).toBe("Prix invalide : menage.");
    expect(error((x) => (x.extras[0].price = "abc"))).toBe("Prix invalide : menage.");
  });

  it("keeps an extra that has no price", () => {
    const current = pricing();
    current.extras[0].price = null;
    expect(normalizePricing({}, current).value.extras[0].price).toBeNull();
  });

  it("refuses two prices for the same day", () => {
    expect(error((x) => (x.seasons[1].ranges[0].from = "06-30"))).toBe(
      "Le 30/06 a déjà un prix : il est dans « Basse saison » et dans « Haute saison ». Raccourcissez l'une des deux périodes.",
    );
    expect(error((x) => x.seasons[1].ranges.push({ from: "08-31", to: "08-31" }))).toBe(
      "Deux périodes de « Haute saison » se chevauchent (le 31/08).",
    );
  });
});

describe("upgradeLegacy", () => {
  it("leaves nothing and current lists alone", () => {
    expect(upgradeLegacy(null, pricing())).toBeNull();
    const current = pricing();
    expect(upgradeLegacy(current, pricing())).toBe(current);
  });

  it("carries the old lowest and highest prices over", () => {
    const value = upgradeLegacy({ formulas: [{ id: "semaine", low: 650, high: 1300 }], extras: [] }, pricing());
    expect(value.formulas.map((f) => f.prices)).toEqual([
      { basse: 650, haute: 1300 },
      { basse: 380, haute: null },
    ]);
    expect(value.extras).toEqual([]);
  });

  it("keeps the defaults for what the old list did not know", () => {
    const defaults = pricing();
    defaults.formulas[0].prices.noel = 1300;
    const value = upgradeLegacy({ formulas: [{ id: "semaine" }, { id: "weekend", high: 500 }] }, defaults);
    expect(value.formulas.map((f) => f.prices)).toEqual(defaults.formulas.map((f) => f.prices));
    expect(value.extras).toEqual(defaults.extras);
    expect(upgradeLegacy({}, defaults).formulas).toEqual(defaults.formulas);
  });
});
