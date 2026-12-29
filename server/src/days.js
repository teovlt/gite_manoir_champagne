/** Dates as "YYYY-MM-DD". A night is named after its evening; a period goes from its arrival to its departure day (excluded). */

const DAY = 86400000;
const time = (iso) => Date.parse(`${iso}T12:00:00Z`);

export const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v;
export const addDays = (iso, n) => {
  const t = time(iso);
  return Number.isNaN(t) ? null : new Date(t + n * DAY).toISOString().slice(0, 10);
};
export const nightsBetween = (from, to) => Math.round((time(to) - time(from)) / DAY);
export const nightsOf = (from, to) => Array.from({ length: Math.max(0, nightsBetween(from, to)) }, (_, i) => addDays(from, i));
/** 0 for Sunday… 6 for Saturday. */
export const weekday = (iso) => new Date(time(iso)).getUTCDay();
export const holds = (period, night) => night >= period.from && night < period.to;
export const overlap = (a, b) => a.from < b.to && a.to > b.from;

/** Easter Sunday (Meeus, Gregorian calendar). */
export function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

/**
 * Long week-ends of a year, from the evening before the first day off to the last one. Easter, Ascension and Whitsun always
 * make one; 1 May, 8 May and 11 November only on a Monday or a Friday.
 */
export function longWeekends(year) {
  const sunday = easter(year);
  const list = [
    { name: "Pâques", from: addDays(sunday, -2), to: addDays(sunday, 1) },
    { name: "Ascension", from: addDays(sunday, 38), to: addDays(sunday, 42) },
    { name: "Pentecôte", from: addDays(sunday, 47), to: addDays(sunday, 50) },
  ];
  for (const [name, day] of [
    ["1er mai", `${year}-05-01`],
    ["8 mai", `${year}-05-08`],
    ["Armistice", `${year}-11-11`],
  ]) {
    if (weekday(day) === 1) list.push({ name, from: addDays(day, -3), to: day });
    if (weekday(day) === 5) list.push({ name, from: addDays(day, -1), to: addDays(day, 2) });
  }
  return list;
}

export const longWeekendOf = (from, to) =>
  [...new Set([from.slice(0, 4), to.slice(0, 4)])].flatMap((y) => longWeekends(Number(y))).find((w) => overlap(w, { from, to })) ?? null;
