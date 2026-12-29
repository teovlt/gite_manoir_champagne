/**
 * Price of a stay as the owners defined it (docs/tarification-planning.md): two night rates, a discount by length, a rate of
 * its own for summer weeks, long week-ends at full price, 5 % off from 13 nights, then a promotion. Not used by the site yet:
 * pricing.js still is.
 *
 * settings: shared/stay-pricing.json. calendar: { low, high, summer }, lists of { from, to } with real dates.
 */
import { holds, isDay, longWeekendOf, nightsBetween, nightsOf } from "./days.js";
import { promoFor } from "./promos.js";

/** To the nearest euro, 0.50 up. The tiny margin undoes binary rounding (634.4999… for 634.50). */
export const euros = (n) => Math.floor(n + 0.5 + 1e-6);

const isIn = (periods, night) => (periods ?? []).some((p) => holds(p, night));
export const seasonOfNight = (calendar, night) => (isIn(calendar.low, night) ? "low" : isIn(calendar.high, night) ? "high" : "mid");

const sum = (list) => list.reduce((a, b) => a + b, 0);
const less = (amount, percent) => amount * (1 - percent / 100);

/** Rate of each billed night: a stay shorter than what is billed repeats its last night. */
const billedRates = ({ rates }, calendar, nights, billed) =>
  Array.from(
    { length: billed },
    (_, i) => rates[seasonOfNight(calendar, nights[Math.min(i, nights.length - 1)]) === "low" ? "low" : "standard"],
  );

/** One night is billed as two, six as seven. */
const BILLED = { 1: 2, 6: 7 };

function part(settings, calendar, nights) {
  const billed = BILLED[nights.length] ?? nights.length;
  const rates = billedRates(settings, calendar, nights, billed);
  const summer = billed === 7 && nights.filter((night) => isIn(calendar.summer, night)).length > nights.length / 2;
  const percent = summer ? settings.summerWeek : settings.discounts[billed];
  return { kind: summer ? "summer" : "standard", nights: nights.length, billed, rates, percent, amount: less(sum(rates), percent) };
}

/**
 * @returns {{ total: number, nights: number, parts: object[], longStay: number, longWeekend: string | null, promo: object | null, formula: string } | null}
 *          null when the dates are not a stay. Whether it may be booked is another matter: stay-rules.js.
 */
export function priceStay(settings, calendar, arrival, departure, promos = []) {
  if (!isDay(arrival) || !isDay(departure) || departure <= arrival) return null;
  const nights = nightsBetween(arrival, departure);
  const all = nightsOf(arrival, departure);
  let parts = [];
  for (let i = 0; i < nights; i += 7) parts.push(part(settings, calendar, all.slice(i, i + 7)));

  // Three nights at full price are the least a long week-end costs
  const weekend = nights < 6 ? longWeekendOf(arrival, departure) : null;
  if (weekend) {
    const rates = billedRates(settings, calendar, all, 3);
    if (sum(rates) >= parts[0].amount) parts = [{ kind: "long-weekend", nights, billed: 3, rates, percent: 0, amount: sum(rates) }];
  }

  const longStay = nights >= settings.longStay.from && !parts.some((p) => p.kind === "summer") ? settings.longStay.percent : 0;
  const net = euros(less(sum(parts.map((p) => p.amount)), longStay));
  const promo = promoFor(promos, arrival, departure);
  const total = promo ? euros(less(net, promo.percent)) : net;
  return {
    total,
    nights,
    parts,
    longStay,
    longWeekend: weekend?.name ?? null,
    promo,
    formula: formulaOf({ parts, longStay, net, promo, total }),
  };
}

// ---------------------------------------------------------------- the sum, written for the owners

const fr = (n) => String(n).replace(".", ",");
const minus = (percent) => (percent ? ` − ${fr(percent)} %` : "");

function ratesText(rates) {
  const groups = [...new Set(rates)].map((rate) =>
    `${rates.filter((r) => r === rate).length} nuits × ${fr(rate)} €`.replace(/^1 nuits/, "1 nuit"),
  );
  return groups.length > 1 ? `(${groups.join(" + ")})` : groups[0];
}

function formulaOf({ parts, longStay, net, promo, total }) {
  const text = parts.map((p) => `${ratesText(p.rates)}${minus(p.percent)}`).join(" + ");
  const base = longStay ? `(${text})${minus(longStay)}` : text;
  return promo ? `${base} = ${net} €${minus(promo.percent)} = ${total} €` : `${base} = ${total} €`;
}
