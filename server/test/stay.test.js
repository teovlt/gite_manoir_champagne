import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays, easter, isDay, longWeekends, nightsOf } from "../src/days.js";
import { cutPromo, promoFor, remainingPromos } from "../src/promos.js";
import { euros, priceStay, seasonOfNight } from "../src/stay-price.js";
import { checkStay } from "../src/stay-rules.js";

/** The owners' own figures: these tests are their document, line by line. */
const settings = JSON.parse(readFileSync(new URL("../../shared/stay-pricing.json", import.meta.url), "utf8"));
const calendar = {
  low: [
    { from: "2027-01-02", to: "2027-03-27" },
    { from: "2027-10-30", to: "2027-12-18" },
  ],
  high: [{ from: "2027-07-03", to: "2027-08-28" }],
  summer: [{ from: "2027-07-03", to: "2027-08-28" }],
  school: [
    { from: "2027-10-16", to: "2027-10-30" },
    { from: "2027-12-18", to: "2028-01-01" },
  ],
};
const MID = "2027-09-11"; // a Saturday
const LOW = "2027-01-09"; // a Saturday
const price = (from, nights, promos) => priceStay(settings, calendar, from, addDays(from, nights), promos);
const total = (from, nights, promos) => price(from, nights, promos).total;

describe("priceStay", () => {
  it.each([
    [1, 480],
    [2, 480],
    [3, 606],
    [4, 708],
    [5, 768],
    [6, 890],
    [7, 890],
  ])("§3.2: %i night(s) at 240 €", (nights, expected) => expect(total(MID, nights)).toBe(expected));

  it("§5: a week in low season is 705 €", () => expect(total(LOW, 7)).toBe(705));

  it("§3.3: a summer week is 1 399 €", () => {
    expect(price("2027-07-10", 7)).toMatchObject({
      total: 1399,
      parts: [{ kind: "summer" }],
      formula: "7 nuits × 240 € − 16,7 % = 1399 €",
    });
    // Two of them: 2 × 1 399,44 €, without the 5 % of long stays
    expect(price("2027-07-10", 14)).toMatchObject({ total: 2799, longStay: 0 });
  });

  it("§3.4: a long week-end is three nights at full price", () => {
    expect(price("2027-05-14", 3)).toMatchObject({ total: 720, longWeekend: "Pentecôte", formula: "3 nuits × 240 € = 720 €" });
    expect(total("2024-11-08", 3)).toBe(720);
    const armistice = { ...calendar, low: [{ from: "2024-11-02", to: "2024-12-21" }] };
    expect(priceStay(settings, armistice, "2024-11-08", "2024-11-11")).toMatchObject({ total: 570, longWeekend: "Armistice" });
    // Never less than that for a fourth night (708 € otherwise), the usual price above
    expect(total("2027-05-13", 4)).toBe(720);
    expect(total("2027-05-13", 5)).toBe(768);
    expect(price("2027-05-08", 14).longWeekend).toBeNull();
  });

  it("§3.5: more than a week adds the week and the nights left", () => {
    expect(total(MID, 10)).toBe(1497); // 890,40 + 606,24
    expect(total(MID, 8)).toBe(1370);
  });

  it("§3.5: 5 % off from 13 nights, billed as 14", () => {
    expect(price(MID, 14)).toMatchObject({ total: 1692, longStay: 5 }); // 1 780,80 × 0,95 = 1 691,76
    expect(total(MID, 13)).toBe(1692);
    expect(price(MID, 12).longStay).toBe(0);
    expect(total(MID, 21)).toBe(2538);
  });

  it("§3.5: a stay over two seasons adds the rates of each", () => {
    expect(total("2027-03-20", 14)).toBe(1516); // (704,90 + 890,40) × 0,95
    expect(price("2027-10-28", 3).formula).toBe("(2 nuits × 240 € + 1 nuit × 190 €) − 15,8 % = 564 €");
  });

  it("§5: a promotion comes off the rounded price", () => {
    const promos = [{ id: "p", mode: "flexible", from: "2027-01-02", to: "2027-01-30", percent: 10 }];
    expect(price(LOW, 7, promos)).toMatchObject({
      total: 635,
      promo: { id: "p" },
      formula: "7 nuits × 190 € − 47 % = 705 € − 10 % = 635 €",
    });
  });

  it("§6: writes the sum behind a price", () => {
    expect(price(MID, 3).formula).toBe("3 nuits × 240 € − 15,8 % = 606 €");
    expect(price(MID, 14).formula).toBe("(7 nuits × 240 € − 47 % + 7 nuits × 240 € − 47 %) − 5 % = 1692 €");
  });

  it("gives no price for what is not a stay", () => {
    for (const [from, to] of [
      [undefined, "2027-01-02"],
      ["2027-13-01", "2027-01-02"],
      ["2027-02-30", "2027-03-05"],
      ["2027-01-02", null],
      ["2027-01-02", "2027-01-02"],
    ])
      expect(priceStay(settings, calendar, from, to)).toBeNull();
  });
});

describe("days", () => {
  it("rounds to the nearest euro, 0.50 up", () => expect([634.5, 634.49, 705 * 0.9].map(euros)).toEqual([635, 634, 635]));

  it("§2.1: the mid season is what is neither low nor high", () => {
    expect(["2027-01-02", "2027-03-27", "2027-07-03"].map((d) => seasonOfNight(calendar, d))).toEqual(["low", "mid", "high"]);
    expect(seasonOfNight({}, "2027-01-02")).toBe("mid");
  });

  it("knows the real days, across the changes of time", () => {
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay(20270102)).toBe(false);
    expect(nightsOf("2027-03-27", "2027-03-30")).toEqual(["2027-03-27", "2027-03-28", "2027-03-29"]);
  });

  it("finds Easter and the long week-ends", () => {
    expect([2024, 2025, 2026, 2027, 2028].map(easter)).toEqual(["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16"]);
    // In 2027, 1 and 8 May are Saturdays and 11 November a Thursday
    expect(longWeekends(2027)).toEqual([
      { name: "Pâques", from: "2027-03-26", to: "2027-03-29" },
      { name: "Ascension", from: "2027-05-05", to: "2027-05-09" },
      { name: "Pentecôte", from: "2027-05-14", to: "2027-05-17" },
    ]);
    expect(longWeekends(2026).slice(3)).toEqual([
      { name: "1er mai", from: "2026-04-30", to: "2026-05-03" },
      { name: "8 mai", from: "2026-05-07", to: "2026-05-10" },
    ]);
  });
});

describe("checkStay", () => {
  const check = (from, nights, { promos, ...more } = {}) =>
    checkStay(settings, { ...calendar, ...more }, from, addDays(from, nights), promos);

  it("takes any stay outside the holidays", () => {
    for (const nights of [1, 2, 5, 10, 28]) expect(check("2027-09-08", nights)).toEqual({ ok: true });
    expect(checkStay(settings, {}, MID, addDays(MID, 2))).toEqual({ ok: true });
  });

  it("§4: school holidays go from Saturday to Saturday, by whole weeks", () => {
    expect(check("2027-10-16", 7)).toEqual({ ok: true });
    expect(check("2027-10-16", 14)).toEqual({ ok: true });
    expect(check("2027-10-16", 3)).toEqual({ ok: false, reason: "min-nights", min: 7 });
    expect(check("2027-10-16", 10)).toEqual({ ok: false, reason: "saturday" });
    expect(check("2027-10-18", 7)).toEqual({ ok: false, reason: "saturday" });
  });

  it("§4: two weeks at least in summer", () => {
    expect(check("2027-07-10", 7)).toEqual({ ok: false, reason: "min-nights", min: 14 });
    for (const nights of [14, 21, 28]) expect(check("2027-07-10", nights)).toEqual({ ok: true });
  });

  it("§4: the owners may allow a stay by hand", () => {
    expect(check("2027-07-10", 7, { exceptions: [{ from: "2027-07-10", to: "2027-07-17" }] })).toEqual({ ok: true });
    expect(check("2027-12-20", 7, { exceptions: [{ from: "2027-12-20", to: "2027-12-27" }] })).toEqual({ ok: true });
    expect(check("2027-12-20", 7, { exceptions: [{ from: "2027-12-20", to: "2027-12-28" }] }).ok).toBe(false);
  });

  it("§3.4: three nights at least on a long week-end", () => {
    expect(check("2027-05-14", 2)).toEqual({ ok: false, reason: "min-nights", min: 3 });
    expect(check("2027-05-14", 3)).toEqual({ ok: true });
  });

  it("§4: a very long stay is quoted by hand", () => expect(check("2027-09-04", 29)).toEqual({ ok: false, reason: "contact" }));

  it("§5: a promotion that cannot be split is booked whole", () => {
    const promo = { id: "p", mode: "exact", from: "2027-01-02", to: "2027-01-09", percent: 20, splittable: false };
    expect(check("2027-01-02", 7, { promos: [promo] })).toEqual({ ok: true });
    expect(check("2027-01-02", 3, { promos: [promo] })).toEqual({ ok: false, reason: "whole-promo", promo });
    expect(check("2027-01-02", 3, { promos: [{ ...promo, splittable: true }] })).toEqual({ ok: true });
  });

  it("refuses what is not a stay", () => {
    expect(checkStay(settings, calendar, null, "2027-01-02")).toEqual({ ok: false, reason: "dates" });
    expect(checkStay(settings, calendar, "2027-01-02", "")).toEqual({ ok: false, reason: "dates" });
    expect(checkStay(settings, calendar, "2027-01-02", "2027-01-01")).toEqual({ ok: false, reason: "dates" });
  });
});

describe("promotions", () => {
  const month = { id: "month", mode: "flexible", from: "2027-02-01", to: "2027-03-01", percent: 10 };
  const week = { id: "week", mode: "exact", from: "2027-02-06", to: "2027-02-13", percent: 15, splittable: true };

  it("applies inside a period, or to the whole of it", () => {
    expect(promoFor([month, week], "2027-02-06", "2027-02-09")).toBe(month);
    expect(promoFor([month], "2027-02-27", "2027-03-02")).toBeNull();
    expect(promoFor([week], "2027-02-06", "2027-02-12")).toBeNull();
  });

  it("gives the best one, never both", () => {
    expect(promoFor([month, week], "2027-02-06", "2027-02-13")).toBe(week);
    expect(promoFor([week, month], "2027-02-06", "2027-02-13")).toBe(week);
  });

  it("ends with the first part booked", () => {
    expect(remainingPromos([month, week], [{ from: "2027-02-12", to: "2027-02-14" }])).toEqual([month]);
    expect(remainingPromos([month, week], [{ from: "2027-02-13", to: "2027-02-14" }])).toEqual([month, week]);
    expect(cutPromo([month, week], "2027-02-12", "2027-02-14")).toBeNull();
  });
});
