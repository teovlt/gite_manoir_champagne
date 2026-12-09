import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarX, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCard, AdminH2, LangSwitch, adminInputClass, adminSecondaryButtonClass, type AdminLang } from "@/components/admin/admin-ui";
import { UsedInContract, usedInContract } from "@/components/admin/contract-preview";
import { useConfirm } from "@/components/admin/confirm-dialog";
import { useSiteData } from "@/providers/site-data-provider";
import { api } from "@/lib/api";
import { formatSeasonRange, nightsBetween } from "@/lib/format";
import type { Pricing, Season, StayQuote } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The form keeps raw strings so owners can type "1 360" or "12,50", and dates as "JJ/MM". */
type Editable = {
  formulas: (Omit<Pricing["formulas"][number], "prices"> & { prices: Record<string, string> })[];
  seasons: (Omit<Season, "ranges"> & { ranges: { from: string; to: string }[] })[];
  extras: (Omit<Pricing["extras"][number], "price"> & { price: string })[];
};

const toDayMonth = (mmdd: string) => (mmdd ? mmdd.split("-").reverse().join("/") : "");
const toMMDD = (v: string) => {
  const m = v.trim().match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})$/);
  return m ? `${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};

const toEditable = (p: Pricing): Editable => ({
  formulas: p.formulas.map((f) => ({
    ...f,
    prices: Object.fromEntries(p.seasons.map((s) => [s.id, f.prices[s.id] == null ? "" : String(f.prices[s.id])])),
  })),
  seasons: p.seasons.map((s) => ({
    ...s,
    note: { ...s.note },
    ranges: s.ranges.map((r) => ({ from: toDayMonth(r.from), to: toDayMonth(r.to) })),
  })),
  extras: p.extras.map((x) => ({ ...x, price: String(x.price) })),
});

const toPayload = (f: Editable) => ({
  formulas: f.formulas.map((x) => ({ id: x.id, prices: x.prices })),
  seasons: f.seasons.map((s) => ({
    id: s.id,
    name: s.name,
    note: s.note,
    ranges: s.ranges.map((r) => ({ from: toMMDD(r.from), to: toMMDD(r.to) })),
  })),
  extras: f.extras.map((x) => ({ id: x.id, price: x.price })),
});

const priceInput = cn(adminInputClass, "w-[96px] rounded-[10px] px-2.5 py-2 text-right");
const dateInput = cn(adminInputClass, "w-[78px] rounded-[10px] px-2.5 py-2 text-center tabular-nums");
const isPrice = (v: string) => /^\d[\d\s]*([.,]\d{1,2})?$/.test(v.trim());
const isOptionalPrice = (v: string) => v.trim() === "" || isPrice(v);
const isValidDay = (v: string) => {
  const mmdd = toMMDD(v);
  return (
    Boolean(mmdd) &&
    !Number.isNaN(Date.parse(`2000-${mmdd}T12:00:00Z`)) &&
    new Date(`2000-${mmdd}T12:00:00Z`).toISOString().slice(5, 10) === mmdd
  );
};

const MAX_SEASONS = 12;
const seasonName = (s: { name: { fr: string } }) => s.name.fr.trim() || "Nouvelle saison";
const dayLabel = (mmdd: string) => formatSeasonRange({ from: mmdd, to: mmdd }).split(" → ")[0];

/**
 * Over the 365 days of a year: the days no period covers (grouped in runs: "18 déc. → 1 janv."), and the
 * periods sharing a day with another one (a day can only have one price), keyed "seasonId:index".
 */
function analyzeCalendar(seasons: Editable["seasons"]) {
  const doy = (mmdd: string) => Math.round((Date.UTC(2001, +mmdd.slice(0, 2) - 1, +mmdd.slice(3)) - Date.UTC(2001, 0, 1)) / 86400000);
  const day = (d: number) => new Date(Date.UTC(2001, 0, 1 + d)).toISOString().slice(5, 10);
  const periods = seasons.flatMap((s) =>
    s.ranges.flatMap((r, i) =>
      isValidDay(r.from) && isValidDay(r.to) ? [{ key: `${s.id}:${i}`, season: s, a: doy(toMMDD(r.from)), b: doy(toMMDD(r.to)) }] : [],
    ),
  );
  const holds = (p: (typeof periods)[number], d: number) => (p.a <= p.b ? d >= p.a && d <= p.b : d >= p.a || d <= p.b);
  const runs: { from: string; to: string }[] = [];
  const clashes = new Map<string, string>();
  for (let d = 0; d < 365; d++) {
    const hit = periods.filter((p) => holds(p, d));
    if (!hit.length) {
      const last = runs.at(-1);
      if (last && doy(last.to) === d - 1) last.to = day(d);
      else runs.push({ from: day(d), to: day(d) });
    }
    for (const p of hit.length > 1 ? hit : []) {
      if (clashes.has(p.key)) continue;
      const other = hit.find((o) => o !== p)!;
      const where = other.season === p.season ? "une autre période de cette saison" : `« ${seasonName(other.season)} »`;
      clashes.set(p.key, `Le ${dayLabel(day(d))} a déjà un prix dans ${where}.`);
    }
  }
  // A run ending on 31 December and one starting on 1 January are one gap.
  if (runs.length > 1 && runs[0].from === "01-01" && runs.at(-1)!.to === "12-31") runs[0].from = runs.pop()!.from;
  return {
    gaps: runs.map((r) => (r.from === r.to ? dayLabel(r.from) : formatSeasonRange(r))),
    clashes,
  };
}

function Simulator({ form }: { form: Editable }) {
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  const [result, setResult] = useState<{ quote: StayQuote | null } | { error: string } | null>(null);
  const nights = arrival && departure ? nightsBetween(arrival, departure) : 0;

  useEffect(() => {
    if (!arrival || !departure || nights < 1) return setResult(null);
    const timer = setTimeout(() => {
      api
        .post<{ quote: StayQuote | null }>("/api/admin/pricing/quote", { pricing: toPayload(form), arrival, departure })
        .then((r) => setResult({ quote: r.quote }))
        .catch((e) => setResult({ error: (e as Error).message }));
    }, 250);
    return () => clearTimeout(timer);
  }, [form, arrival, departure, nights]);

  return (
    <AdminCard className="mb-8 flex flex-wrap items-end gap-x-6 gap-y-4 p-5">
      <div className="flex flex-col gap-1">
        <label htmlFor="sim-arrival" className="text-[12px] uppercase tracking-[0.5px] text-stone">
          Arrivée
        </label>
        <input
          id="sim-arrival"
          type="date"
          value={arrival}
          onChange={(e) => setArrival(e.target.value)}
          className={cn(adminInputClass, "w-auto py-2")}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="sim-departure" className="text-[12px] uppercase tracking-[0.5px] text-stone">
          Départ
        </label>
        <input
          id="sim-departure"
          type="date"
          value={departure}
          min={arrival || undefined}
          onChange={(e) => setDeparture(e.target.value)}
          className={cn(adminInputClass, "w-auto py-2")}
        />
      </div>
      <div className="min-w-[220px] flex-1 pb-1.5 text-sm" aria-live="polite">
        {!result && <span className="text-stone">Choisissez des dates pour voir le loyer qui sera écrit dans le contrat.</span>}
        {result && "error" in result && <span className="text-clay">{result.error}</span>}
        {result && "quote" in result && !result.quote && (
          <span className="text-clay">Pas de prix pour ces dates : une saison n'a pas de dates ou pas de prix à la semaine.</span>
        )}
        {result && "quote" in result && result.quote && (
          <>
            <strong className="font-serif text-xl font-semibold text-clay">{result.quote.total.toLocaleString("fr-FR")} €</strong>{" "}
            <span className="text-stone">
              · {nights} nuit{nights > 1 ? "s" : ""} · {result.quote.label}
            </span>
          </>
        )}
      </div>
    </AdminCard>
  );
}

export function AdminPricing() {
  const { data, refresh } = useSiteData();
  const [form, setForm] = useState<Editable>(() => toEditable(data.pricing));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lang, setLang] = useState<AdminLang>("fr");
  const confirm = useConfirm();

  useEffect(() => {
    api
      .get<Pricing>("/api/admin/pricing")
      .then((p) => setForm(toEditable(p)))
      .catch((e) => toast.error(e.message));
  }, []);

  const change = (fn: (f: Editable) => Editable) => {
    setForm(fn);
    setDirty(true);
  };
  const setPrice = (formula: string, season: string, value: string) =>
    change((f) => ({ ...f, formulas: f.formulas.map((x) => (x.id === formula ? { ...x, prices: { ...x.prices, [season]: value } } : x)) }));
  const setSeason = (id: string, patch: (s: Editable["seasons"][number]) => Partial<Editable["seasons"][number]>) =>
    change((f) => ({ ...f, seasons: f.seasons.map((s) => (s.id === id ? { ...s, ...patch(s) } : s)) }));
  const addSeason = () => {
    const id = `s-${Date.now().toString(36)}`;
    change((f) => ({
      ...f,
      seasons: [...f.seasons, { id, name: { fr: "", en: "", de: "" }, note: { fr: "", en: "", de: "" }, ranges: [{ from: "", to: "" }] }],
      formulas: f.formulas.map((x) => ({ ...x, prices: { ...x.prices, [id]: "" } })),
    }));
  };
  const removeSeason = async (s: Editable["seasons"][number]) => {
    const ok = await confirm({
      title: `Supprimer « ${seasonName(s)} » ?`,
      message:
        "Ses dates et ses prix seront retirés à l'enregistrement. Les jours qu'elle couvrait n'auront plus de prix tant qu'une autre saison ne les reprend pas.",
      confirmLabel: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    change((f) => ({
      ...f,
      seasons: f.seasons.filter((x) => x.id !== s.id),
      formulas: f.formulas.map((x) => ({ ...x, prices: Object.fromEntries(Object.entries(x.prices).filter(([k]) => k !== s.id)) })),
    }));
  };
  const setExtra = (id: string, price: string) =>
    change((f) => ({ ...f, extras: f.extras.map((x) => (x.id === id ? { ...x, price } : x)) }));

  const invalidPrice =
    form.formulas.some((f) => Object.values(f.prices).some((v) => !isOptionalPrice(v))) || form.extras.some((x) => !isPrice(x.price));
  // A period left empty is dropped on save (the season simply has no dates yet).
  const invalidDate = form.seasons.some((s) => s.ranges.some((r) => (r.from || r.to) && (!isValidDay(r.from) || !isValidDay(r.to))));
  const { gaps, clashes } = useMemo(() => analyzeCalendar(form.seasons), [form.seasons]);
  const undated = form.seasons.filter((s) => !s.ranges.some((r) => isValidDay(r.from) && isValidDay(r.to)));
  const unnamed = form.seasons.some((s) => !s.name.fr.trim());

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.put<Pricing>("/api/admin/pricing", toPayload(form));
      setForm(toEditable(saved));
      setDirty(false);
      await refresh();
      toast.success("Tarifs enregistrés : la page Tarifs et les contrats sont à jour.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {(gaps.length > 0 || undated.length > 0) && (
        <div
          role="status"
          className="mb-8 flex gap-3.5 rounded-2xl border border-clay/40 bg-[#FBEDE4] px-5 py-4 text-[13.5px] text-[#7A3A1F]"
        >
          <CalendarX className="mt-0.5 size-5 shrink-0 text-clay" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <strong className="text-[14px] font-semibold text-[#5E2A14]">Des dates n'ont pas encore de prix</strong>
            {gaps.length > 0 && <span>Aucune saison ne couvre : {gaps.join(", ")}.</span>}
            {undated.length > 0 && (
              <span>
                {undated.length > 1 ? "Ces saisons n'ont" : "Cette saison n'a"} pas encore de dates :{" "}
                {undated.map((s) => `« ${seasonName(s)} »`).join(", ")}.
              </span>
            )}
            <span>
              Une demande de réservation à ces dates arrivera avec un contrat <strong>sans loyer</strong> (loyer, acompte et solde à
              compléter à la main). Ajoutez les dates dans « Dates des saisons » ci-dessous.
            </span>
          </div>
        </div>
      )}
      <AdminH2 className="mb-1.5">Prix par saison</AdminH2>
      <p className="mb-4 text-[13px] text-stone">
        Laissez une case vide si la formule n'est pas proposée pendant cette saison (elle s'affiche « — » sur le site). Ces prix remplissent
        le loyer du contrat de location <UsedInContract />
      </p>
      <AdminCard className="mb-8 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-wheat">
              <th className="px-5 py-3.5 font-semibold">Formule</th>
              {form.seasons.map((s) => (
                <th key={s.id} className="px-3 py-3.5 font-semibold">
                  {seasonName(s)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {form.formulas.map((f) => (
              <tr key={f.id} className="border-t border-line">
                <td className="px-5 py-3">
                  <span className="font-semibold">{f.name.fr}</span>
                  <span className="block text-[12px] text-stone">{f.duration.fr}</span>
                </td>
                {form.seasons.map((s) => (
                  <td key={s.id} className="whitespace-nowrap px-3 py-3">
                    <input
                      aria-label={`${f.name.fr} — ${seasonName(s)}`}
                      inputMode="decimal"
                      placeholder="—"
                      value={f.prices[s.id] ?? ""}
                      onChange={(e) => setPrice(f.id, s.id, e.target.value)}
                      className={cn(priceInput, !isOptionalPrice(f.prices[s.id] ?? "") && "border-clay")}
                    />{" "}
                    €
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>

      <div className="mb-1.5 flex flex-wrap items-center gap-4">
        <AdminH2>Dates des saisons</AdminH2>
        <LangSwitch value={lang} onChange={setLang} />
      </div>
      <p className="mb-4 text-[13px] text-stone">
        Jour et mois (JJ/MM), valables chaque année ; une période peut passer le Nouvel An (18/12 → 01/01). Un jour ne peut avoir qu'un prix
        : pour ajouter Pâques, raccourcissez d'abord la saison qui couvre déjà ces dates. Le contrat prend la saison où tombent la plupart
        des nuits du séjour.
      </p>
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
        {form.seasons.map((s) => (
          <AdminCard key={s.id} className="flex flex-col gap-3 p-[18px]">
            <div className="flex items-center gap-2">
              <input
                aria-label={`Nom de la saison (${lang.toUpperCase()})`}
                value={s.name[lang] ?? ""}
                placeholder={lang === "fr" ? "Nom, ex. Pâques" : s.name.fr || "Nom de la saison"}
                onChange={(e) => setSeason(s.id, (x) => ({ name: { ...x.name, [lang]: e.target.value } }))}
                className={cn(
                  adminInputClass,
                  "rounded-[10px] px-2.5 py-1.5 text-[12.5px] font-semibold uppercase tracking-[0.5px] text-clay",
                  lang === "fr" && !s.name.fr.trim() && "border-clay",
                )}
              />
              {form.seasons.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeSeason(s)}
                  className="shrink-0 rounded-full p-1.5 text-stone hover:bg-line hover:text-clay"
                  title="Supprimer cette saison"
                  aria-label={`Supprimer la saison ${seasonName(s)}`}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            {s.ranges.map((r, i) => (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-sm text-ink-soft">
                  Du
                  <input
                    aria-label={`${seasonName(s)}, période ${i + 1} : début (JJ/MM)`}
                    placeholder="JJ/MM"
                    value={r.from}
                    onChange={(e) =>
                      setSeason(s.id, (x) => ({ ranges: x.ranges.map((y, j) => (j === i ? { ...y, from: e.target.value } : y)) }))
                    }
                    className={cn(dateInput, ((r.from && !isValidDay(r.from)) || clashes.has(`${s.id}:${i}`)) && "border-clay")}
                  />
                  au
                  <input
                    aria-label={`${seasonName(s)}, période ${i + 1} : fin (JJ/MM)`}
                    placeholder="JJ/MM"
                    value={r.to}
                    onChange={(e) =>
                      setSeason(s.id, (x) => ({ ranges: x.ranges.map((y, j) => (j === i ? { ...y, to: e.target.value } : y)) }))
                    }
                    className={cn(dateInput, ((r.to && !isValidDay(r.to)) || clashes.has(`${s.id}:${i}`)) && "border-clay")}
                  />
                  <button
                    type="button"
                    onClick={() => setSeason(s.id, (x) => ({ ranges: x.ranges.filter((_, j) => j !== i) }))}
                    className="ml-auto rounded-full p-1.5 text-stone hover:bg-line hover:text-clay"
                    aria-label={`Retirer la période ${i + 1} de ${seasonName(s)}`}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {clashes.has(`${s.id}:${i}`) && <span className="text-[12.5px] text-clay">{clashes.get(`${s.id}:${i}`)}</span>}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setSeason(s.id, (x) => ({ ranges: [...x.ranges, { from: "", to: "" }] }))}
              className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-clay hover:text-[#8A3B22]"
            >
              <Plus className="size-4" /> Ajouter une période
            </button>
            <label className="mt-1 flex flex-col gap-1 text-[12px] uppercase tracking-[0.5px] text-stone">
              Précision affichée ({lang.toUpperCase()})
              <input
                value={s.note[lang] ?? ""}
                placeholder={lang === "fr" ? "Ex. 7 nuits minimum" : s.note.fr}
                onChange={(e) => setSeason(s.id, (x) => ({ note: { ...x.note, [lang]: e.target.value } }))}
                className={cn(adminInputClass, "py-2 text-sm normal-case tracking-normal")}
              />
            </label>
          </AdminCard>
        ))}
      </div>
      {form.seasons.length < MAX_SEASONS && (
        <button type="button" onClick={addSeason} className={cn(adminSecondaryButtonClass, "mb-8")}>
          <Plus className="size-4" /> Ajouter une saison
        </button>
      )}

      <AdminH2 className="mb-1.5 mt-8">Simulateur de séjour</AdminH2>
      <p className="mb-4 text-[13px] text-stone">
        Calculé avec la grille ci-dessus, même avant d'enregistrer. Le séjour est découpé en semaines depuis le jour d'arrivée, puis les
        nuits restantes prennent la formule de même durée (ou un prorata de la semaine si elle n'existe pas pour la saison).
      </p>
      <Simulator form={form} />

      <AdminH2 className="mb-4">Suppléments &amp; options</AdminH2>
      <AdminCard className="mb-8 px-5 py-1.5">
        {form.extras.map((x, i) => (
          <div
            key={x.id}
            className={cn("flex items-center justify-between gap-4 py-3", i < form.extras.length - 1 && "border-b border-line")}
          >
            <label htmlFor={`extra-${x.id}`} className="text-sm text-ink-soft">
              {x.label.fr}
              {x.unit.fr && <span className="text-stone"> ({x.unit.fr.replace(/^\/\s*/, "par ")})</span>}
              {usedInContract(x) && <UsedInContract />}
            </label>
            <span className="whitespace-nowrap text-sm">
              <input
                id={`extra-${x.id}`}
                inputMode="decimal"
                value={x.price}
                onChange={(e) => setExtra(x.id, e.target.value)}
                className={cn(priceInput, !isPrice(x.price) && "border-clay")}
              />{" "}
              €
            </span>
          </div>
        ))}
      </AdminCard>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="clay"
          size="pillMd"
          className="px-8"
          disabled={!dirty || invalidPrice || invalidDate || clashes.size > 0 || unnamed || saving}
          onClick={save}
        >
          {saving ? "Enregistrement…" : "Enregistrer les tarifs"}
        </Button>
        {invalidPrice && <span className="text-[13px] text-clay">Vérifiez les montants surlignés (nombres uniquement).</span>}
        {invalidDate && <span className="text-[13px] text-clay">Vérifiez les dates surlignées (JJ/MM).</span>}
        {clashes.size > 0 && (
          <span className="text-[13px] text-clay">
            Des périodes se chevauchent : un jour ne peut avoir qu'un prix (voir « Dates des saisons »).
          </span>
        )}
        {unnamed && <span className="text-[13px] text-clay">Donnez un nom (FR) à chaque saison.</span>}
      </div>
    </>
  );
}
