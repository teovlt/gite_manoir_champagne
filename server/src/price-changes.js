/**
 * Prices of the owners' requirements (29 December 2026) that fit in the current price list. Christmas is left as it is until
 * they confirm it. Applied by set-prices.js.
 */
export const PRICE_CHANGES = {
  formulas: {
    semaine: { basse: 705, moyenne: 890, haute: 1399 },
    "weekend-2": { basse: 380, moyenne: 480 },
    // « Vendredi → lundi (pont) »: three nights at full price
    "weekend-3": { basse: 570, moyenne: 720 },
    midweek: { basse: 560, moyenne: 708 },
  },
  extras: { "chauffage-weekend": 45 },
};

/**
 * Input for normalizePricing with these prices over the current ones, and what it changes.
 * @returns {{ input: object, lines: string[], missing: string[] }} missing: what the current list does not have
 */
export function withChanges(current, { formulas, extras }) {
  const input = structuredClone(current);
  const lines = [];
  const missing = [];
  for (const [id, prices] of Object.entries(formulas)) {
    const formula = input.formulas.find((f) => f.id === id);
    for (const [seasonId, price] of Object.entries(prices)) {
      const season = input.seasons.find((s) => s.id === seasonId);
      if (!formula || !season) {
        missing.push(`${id} / ${seasonId}`);
        continue;
      }
      const was = formula.prices[seasonId] ?? null;
      if (was === price) continue;
      lines.push(`${formula.name.fr} (${season.name.fr}) ${was === null ? "—" : `${was} €`} → ${price} €`);
      formula.prices[seasonId] = price;
    }
  }
  for (const [id, price] of Object.entries(extras)) {
    const extra = input.extras.find((x) => x.id === id);
    if (!extra) missing.push(id);
    else if (extra.price !== price) {
      lines.push(`${extra.label.fr} ${extra.price} → ${price} €`);
      extra.price = price;
    }
  }
  return { input, lines, missing };
}
