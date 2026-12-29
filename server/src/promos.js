/**
 * Promotions, in percent of the price already worked out for the stay. { id, mode, from, to, percent, splittable }:
 *   "flexible"  any stay inside the period
 *   "exact"     only the whole period. Not splittable: a part of it cannot be booked. Splittable: it can, at the normal price,
 *               and the promotion ends with the first part booked.
 */
import { overlap } from "./days.js";

const isWhole = (promo, arrival, departure) => promo.from === arrival && promo.to === departure;

/** The promotion a stay gets: the best one, never two together. */
export function promoFor(promos, arrival, departure) {
  const inside = promos.filter((p) => (p.mode === "exact" ? isWhole(p, arrival, departure) : p.from <= arrival && p.to >= departure));
  return inside.reduce((best, p) => (p.percent > (best?.percent ?? 0) ? p : best), null);
}

/** The promotion whose dates can only be booked as a whole, and that this stay would cut. */
export const cutPromo = (promos, arrival, departure) =>
  promos.find(
    (p) => p.mode === "exact" && !p.splittable && !isWhole(p, arrival, departure) && overlap(p, { from: arrival, to: departure }),
  ) ?? null;

/** Promotions still valid once these stays ({ from, to }) are booked: a whole period no longer free is over. */
export const remainingPromos = (promos, stays) => promos.filter((p) => p.mode !== "exact" || !stays.some((s) => overlap(p, s)));
