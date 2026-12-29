/**
 * May this stay be asked for online? The owners' rules (docs/tarification-planning.md), apart from the price and from the
 * dates already taken. Not used by the site yet.
 *
 * calendar: { school, summer, exceptions }, lists of { from, to }. An exception is a stay the owners allow by hand
 * whatever the rules: a week from Monday to Monday at Christmas, a single week left in summer.
 */
import { isDay, longWeekendOf, nightsBetween, overlap, weekday } from "./days.js";
import { cutPromo } from "./promos.js";

const SATURDAY = 6;
const refuse = (reason, details = {}) => ({ ok: false, reason, ...details });

/** @returns {{ ok: true } | { ok: false, reason: string, min?: number, promo?: object }} `contact`: to be quoted by hand. */
export function checkStay(settings, calendar, arrival, departure, promos = []) {
  if (!isDay(arrival) || !isDay(departure) || departure <= arrival) return refuse("dates");
  const stay = { from: arrival, to: departure };
  const nights = nightsBetween(arrival, departure);

  const promo = cutPromo(promos, arrival, departure);
  if (promo) return refuse("whole-promo", { promo });
  if (calendar.exceptions?.some((e) => e.from === arrival && e.to === departure)) return { ok: true };
  if (nights > settings.maxNights) return refuse("contact");

  const touches = (periods) => periods?.some((p) => overlap(p, stay));
  const summer = touches(calendar.summer);
  if (summer || touches(calendar.school)) {
    const min = summer ? 14 : 7;
    if (nights < min) return refuse("min-nights", { min });
    if (weekday(arrival) !== SATURDAY || nights % 7) return refuse("saturday");
    return { ok: true };
  }
  if (nights < 3 && longWeekendOf(arrival, departure)) return refuse("min-nights", { min: 3 });
  return { ok: true };
}
