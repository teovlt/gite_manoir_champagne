/**
 * Price list by season: every season has its dates (day/month, the same each year) and every formula a
 * price per season (null: not offered that season, e.g. week-ends in high season). From these the rent
 * of a stay is worked out for the rental contract and the admin.
 */

const MMDD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LANGS = ["fr", "en", "de"];

const money = (v) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 100) / 100 : undefined;
};
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const translatedText = (v, max) => Object.fromEntries(LANGS.map((l) => [l, text(v?.[l], max)]));

/** Pricing stored before seasons had dates and prices: low/high per formula, periods as text. */
export function upgradeLegacy(stored, defaults) {
  if (!stored || stored.formulas?.every((f) => f.prices)) return stored;
  const old = new Map((stored.formulas ?? []).map((f) => [f.id, f]));
  return {
    ...defaults,
    formulas: defaults.formulas.map((f) => {
      const o = old.get(f.id);
      if (!o) return f;
      // The old grid only knew its lowest (low season) and highest prices.
      const prices = { ...f.prices, basse: o.low ?? f.prices.basse };
      const top = Object.entries(f.prices).filter(([id, p]) => id !== "basse" && p !== null);
      const highest = top.reduce((a, b) => (b[1] > (a?.[1] ?? -1) ? b : a), null);
      if (highest && typeof o.high === "number") prices[highest[0]] = o.high;
      return { ...f, prices };
    }),
    extras: stored.extras ?? defaults.extras,
  };
}

/**
 * Validates a pricing sent by the admin over the current one: ids, names and durations stay those of
 * `current`; prices, season dates and notes come from `input`. Returns { value } or { error }.
 */
export function normalizePricing(input, current) {
  const byId = (list) => new Map((Array.isArray(list) ? list : []).map((x) => [x?.id, x]));
  const formulas = byId(input?.formulas);
  const seasons = byId(input?.seasons);
  const extras = byId(input?.extras);
  const errors = [];

  const nextSeasons = current.seasons.map((s) => {
    const u = seasons.get(s.id);
    if (!u) return s;
    const ranges = (Array.isArray(u.ranges) ? u.ranges : [])
      .map((r) => ({ from: text(r?.from, 5), to: text(r?.to, 5) }))
      .filter((r) => r.from || r.to)
      .slice(0, 8);
    if (ranges.some((r) => !MMDD.test(r.from) || !MMDD.test(r.to))) errors.push(`Dates invalides pour « ${s.name.fr} ».`);
    return { ...s, ranges, note: translatedText(u.note, 200) };
  });

  const nextFormulas = current.formulas.map((f) => {
    const u = formulas.get(f.id);
    if (!u) return f;
    const prices = Object.fromEntries(
      current.seasons.map((s) => {
        const p = money(u.prices?.[s.id]);
        if (p === undefined) errors.push(`Prix invalide : ${f.name.fr}, ${s.name.fr}.`);
        return [s.id, p ?? null];
      }),
    );
    return { ...f, prices };
  });

  const nextExtras = current.extras.map((x) => {
    const p = extras.has(x.id) ? money(extras.get(x.id).price) : x.price;
    if (p === undefined || p === null) {
      if (extras.has(x.id)) errors.push(`Prix invalide : ${x.label.fr}.`);
      return x;
    }
    return { ...x, price: p };
  });

  if (errors.length) return { error: errors[0] };
  const overlap = overlaps(nextSeasons);
  if (overlap) return { error: overlap };
  return { value: { formulas: nextFormulas, seasons: nextSeasons, extras: nextExtras } };
}

// ---------------------------------------------------------------- seasons over the calendar

const dayOfYear = (mmdd) => {
  const [m, d] = mmdd.split("-").map(Number);
  return Math.round((Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 86400000); // 2001: not a leap year
};
/** Does the range (inclusive, may run over New Year) hold this MM-DD? 29 February counts as 28. */
const inRange = (mmdd, r) => {
  const x = dayOfYear(mmdd === "02-29" ? "02-28" : mmdd);
  const a = dayOfYear(r.from);
  const b = dayOfYear(r.to);
  return a <= b ? x >= a && x <= b : x >= a || x <= b;
};

/** First error found when two seasons share a day, or null. */
function overlaps(seasons) {
  for (let d = 0; d < 365; d++) {
    const date = new Date(Date.UTC(2001, 0, 1 + d)).toISOString().slice(5, 10);
    const hit = seasons.filter((s) => s.ranges.some((r) => MMDD.test(r.from) && MMDD.test(r.to) && inRange(date, r)));
    if (hit.length > 1) return `« ${hit[0].name.fr} » et « ${hit[1].name.fr} » se chevauchent (le ${date.split("-").reverse().join("/")}).`;
  }
  return null;
}

/** Days of the year (DD/MM) that no season covers, shown as a warning in the admin. */
export function uncoveredDays(seasons) {
  const out = [];
  for (let d = 0; d < 365; d++) {
    const date = new Date(Date.UTC(2001, 0, 1 + d)).toISOString().slice(5, 10);
    if (!seasons.some((s) => s.ranges.some((r) => inRange(date, r)))) out.push(date);
  }
  return out;
}

/** Season of a night (ISO date of the evening), or null if no season covers it. */
export const seasonOf = (pricing, iso) => pricing.seasons.find((s) => s.ranges.some((r) => inRange(iso.slice(5, 10), r))) ?? null;

// ---------------------------------------------------------------- rent of a stay

const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Season most of these nights fall in (the earliest one on a tie). */
function mainSeason(pricing, start, nights) {
  const count = new Map();
  for (let i = 0; i < nights; i++) {
    const s = seasonOf(pricing, addDays(start, i));
    if (!s) return null;
    count.set(s, (count.get(s) ?? 0) + 1);
  }
  return [...count.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/**
 * Rent of a stay from the price list. The stay is cut into weeks from the arrival day, then the
 * remaining nights; each part takes the price of the season most of its nights fall in. Remaining
 * nights use the formula of that length when it is offered that season, otherwise a share of the week.
 *
 * @returns {{ total: number, parts: { label: string, nights: number, season: string, amount: number }[], label: string } | null}
 *          null when the dates are not priced (no season, or no week price for it).
 */
export function quoteStay(pricing, arrival, departure) {
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  if (!pricing?.formulas || !ISO.test(arrival ?? "") || !ISO.test(departure ?? "")) return null;
  const nights = Math.round((Date.parse(departure) - Date.parse(arrival)) / 86400000);
  if (nights < 1 || nights > 120) return null;
  const week = pricing.formulas.find((f) => f.nights === 7);
  const parts = [];

  const weeks = Math.floor(nights / 7);
  for (let i = 0; i < weeks; i++) {
    const season = mainSeason(pricing, addDays(arrival, 7 * i), 7);
    const amount = season && week?.prices[season.id];
    if (typeof amount !== "number") return null;
    parts.push({ label: week.name.fr, nights: 7, season: season.name.fr, amount });
  }

  const rest = nights % 7;
  if (rest) {
    const season = mainSeason(pricing, addDays(arrival, 7 * weeks), rest);
    if (!season) return null;
    const formula = pricing.formulas.find((f) => f.nights === rest && typeof f.prices[season.id] === "number");
    if (formula) parts.push({ label: formula.name.fr, nights: rest, season: season.name.fr, amount: formula.prices[season.id] });
    else {
      const weekPrice = week?.prices[season.id];
      if (typeof weekPrice !== "number") return null;
      parts.push({
        label: `${rest} nuit${rest > 1 ? "s" : ""} (prorata semaine)`,
        nights: rest,
        season: season.name.fr,
        amount: Math.round((weekPrice * rest) / 7),
      });
    }
  }

  // "2 × Semaine · Haute saison + Week-end · 3 nuits · Moyenne saison"
  const groups = [];
  for (const p of parts) {
    const g = groups.find((x) => x.label === p.label && x.season === p.season);
    if (g) g.n++;
    else groups.push({ ...p, n: 1 });
  }
  const label = groups.map((g) => `${g.n > 1 ? `${g.n} × ` : ""}${g.label} · ${g.season}`).join(" + ");
  return { total: parts.reduce((s, p) => s + p.amount, 0), parts, label };
}
