import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AdminCard,
  AdminH2,
  AdminLabel,
  InfoNote,
  LangSwitch,
  adminInputClass,
  adminSecondaryButtonClass,
  type AdminLang,
} from "@/components/admin/admin-ui";
import { useConfirm } from "@/components/admin/confirm-dialog";
import { CONTRACT_EXTRAS, ContractPreview, fieldId } from "@/components/admin/contract-preview";
import { useAuth } from "@/providers/auth-provider";
import { useSiteData } from "@/providers/site-data-provider";
import { api } from "@/lib/api";
import { isAdmin } from "@/lib/roles";
import type { ContractSettings, ContractTranslation, Pricing, SiteSettings } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ContractResponse {
  settings: ContractSettings;
  defaults: ContractSettings;
  variables: Record<string, string>;
}

type Group = "owner" | "classement" | "terms" | "texts";
type TrLang = keyof ContractSettings["translations"];
type TrKey = Exclude<keyof ContractTranslation, "articles">;
type Article = ContractSettings["articles"][number];

const TR_LANGS: TrLang[] = ["en", "de"];
const LANG_NAME: Record<AdminLang, string> = { fr: "français", en: "anglais", de: "allemand" };

/** Translated texts left empty (the contract then shows the French text). */
function untranslated(form: ContractSettings, lang: TrLang) {
  const t = form.translations[lang];
  const texts: [TrKey, string][] = [
    ["intro", form.texts.intro],
    ["lodging", form.texts.lodging],
    ["rentIncludes", form.texts.rentIncludes],
    ["paymentMethods", form.terms.paymentMethods],
    ["securityDepositMethod", form.terms.securityDepositMethod],
  ];
  return (
    texts.filter(([k, fr]) => fr.trim() && !t[k].trim()).length +
    form.articles.reduce(
      (n, a, i) => n + (a.title.trim() && !t.articles[i]?.title.trim() ? 1 : 0) + (a.text.trim() && !t.articles[i]?.text.trim() ? 1 : 0),
      0,
    )
  );
}

const isPrice = (v: string) => /^\d[\d\s]*([.,]\d{1,2})?$/.test(v.trim());
const toNumber = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));

/** Downloads the Word file returned by the API. */
async function downloadDocx(url: string, body: unknown, fileName: string) {
  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Impossible de générer le contrat.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Small "linked to another page" label next to a block. */
const LinkedTo = ({ to, label }: { to: string; label: string }) => (
  <Link
    to={to}
    title={`Ces valeurs sont les mêmes que sur la page ${label} : les modifier ici les change aussi là-bas.`}
    className="rounded-full bg-moss-light px-2.5 py-1 text-[11.5px] font-semibold text-forest hover:bg-sage/40"
  >
    Lié à {label} →
  </Link>
);

export function AdminContract() {
  const { user } = useAuth();
  const { refresh } = useSiteData();
  const confirm = useConfirm();
  const canEdit = isAdmin(user);

  const [form, setForm] = useState<ContractSettings | null>(null);
  const [meta, setMeta] = useState<Omit<ContractResponse, "settings"> | null>(null);
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [siteFull, setSiteFull] = useState<SiteSettings | null>(null);
  const [site, setSite] = useState({ phone: "", address: "" });
  const [dirty, setDirty] = useState({ contract: false, prices: false, site: false });
  const [saving, setSaving] = useState(false);
  const [textLang, setTextLang] = useState<AdminLang>("fr");

  useEffect(() => {
    Promise.all([
      api.get<ContractResponse>("/api/admin/contract-settings"),
      api.get<Pricing>("/api/admin/pricing"),
      api.get<SiteSettings>("/api/admin/settings"),
    ])
      .then(([{ settings, ...rest }, p, s]) => {
        setForm(settings);
        setMeta(rest);
        setPricing(p);
        setPrices(Object.fromEntries(p.extras.map((x) => [x.id, String(x.price)])));
        setSiteFull(s);
        setSite({ phone: s.phone, address: s.address });
      })
      .catch((e) => toast.error(e.message));
  }, []);

  const preview = useMemo(
    () =>
      form && pricing
        ? {
            settings: form,
            extras: pricing.extras.map((x) => ({
              id: x.id,
              label: x.label.fr,
              price: isPrice(prices[x.id] ?? "") ? toNumber(prices[x.id]) : x.price,
            })),
            phone: site.phone,
            address: site.address,
          }
        : null,
    [form, pricing, prices, site],
  );

  if (!form || !meta || !pricing || !siteFull || !preview)
    return <AdminCard className="p-6 text-[13.5px] text-stone">Chargement…</AdminCard>;

  const anyDirty = dirty.contract || dirty.prices || dirty.site;
  const badPrice = CONTRACT_EXTRAS.some((id) => prices[id] !== undefined && !isPrice(prices[id]));

  const change = (next: ContractSettings) => {
    setForm(next);
    setDirty((d) => ({ ...d, contract: true }));
  };
  const set = <G extends Group>(group: G, key: keyof ContractSettings[G], value: string) =>
    change({ ...form, [group]: { ...form[group], [key]: value } });
  const setArticle = (i: number, patch: Partial<Article>) =>
    change({ ...form, articles: form.articles.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  /** Same change to the French articles and to their translations, which follow them one by one. */
  const changeArticles = (edit: (list: Article[]) => Article[]) =>
    change({
      ...form,
      articles: edit(form.articles),
      translations: Object.fromEntries(
        TR_LANGS.map((l) => {
          const t = form.translations[l];
          const aligned = form.articles.map((_, i) => t.articles[i] ?? { title: "", text: "" });
          return [l, { ...t, articles: edit(aligned) }];
        }),
      ) as ContractSettings["translations"],
    });
  const moveArticle = (i: number, delta: number) =>
    changeArticles((list) => {
      const next = [...list];
      [next[i], next[i + delta]] = [next[i + delta], next[i]];
      return next;
    });
  const setTr = (lang: TrLang, patch: Partial<ContractTranslation>) =>
    change({ ...form, translations: { ...form.translations, [lang]: { ...form.translations[lang], ...patch } } });
  const setTrArticle = (lang: TrLang, i: number, patch: Partial<Article>) =>
    setTr(lang, {
      articles: form.articles.map((_, j) => {
        const a = form.translations[lang].articles[j] ?? { title: "", text: "" };
        return j === i ? { ...a, ...patch } : a;
      }),
    });

  const save = async () => {
    setSaving(true);
    try {
      if (dirty.contract) setForm(await api.put<ContractSettings>("/api/admin/contract-settings", form));
      if (dirty.prices) {
        const saved = await api.put<Pricing>("/api/admin/pricing", {
          extras: pricing.extras.map((x) => ({ id: x.id, price: prices[x.id] ?? String(x.price) })),
        });
        setPricing(saved);
      }
      if (dirty.site) setSiteFull(await api.put<SiteSettings>("/api/admin/settings", { ...siteFull, ...site }));
      setDirty({ contract: false, prices: false, site: false });
      await refresh();
      toast.success("Enregistré. Les prochains contrats utiliseront ces valeurs.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const downloadPreview = () =>
    downloadDocx(`/api/admin/contract-settings/preview?lang=${textLang}`, form, `apercu-contrat-${textLang}.docx`).catch((e) =>
      toast.error(e.message),
    );

  const resetTexts = async () => {
    const ok = await confirm({
      title: "Rétablir les textes d'origine ?",
      message:
        "Le texte d'introduction, les mentions et tous les articles reprennent leur version d'origine, en français, en anglais et en allemand. Les montants et les délais ne changent pas.",
      confirmLabel: "Rétablir",
    });
    if (ok)
      change({
        ...form,
        texts: meta.defaults.texts,
        articles: meta.defaults.articles,
        terms: {
          ...form.terms,
          paymentMethods: meta.defaults.terms.paymentMethods,
          securityDepositMethod: meta.defaults.terms.securityDepositMethod,
        },
        translations: meta.defaults.translations,
      });
  };

  const field = (group: Group, key: string, label: string, o: { type?: string; hint?: string; suffix?: string } = {}) => {
    const id = fieldId(`${group}.${key}`);
    const value = (form[group] as Record<string, string | number>)[key];
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <AdminLabel htmlFor={id}>{label}</AdminLabel>
        <div className="flex items-center gap-2">
          <input
            id={id}
            type={o.type ?? "text"}
            value={value ?? ""}
            disabled={!canEdit}
            onChange={(e) => set(group, key as never, e.target.value)}
            className={cn(adminInputClass, "py-2.5 text-[14px] transition-shadow", o.suffix && "max-w-[110px]")}
          />
          {o.suffix && <span className="text-[13px] text-stone">{o.suffix}</span>}
        </div>
        {o.hint && <p className="text-[12px] text-stone">{o.hint}</p>}
      </div>
    );
  };
  const area = (key: keyof ContractSettings["texts"], label: string, rows = 3) => (
    <div className="flex flex-col gap-1.5">
      <AdminLabel htmlFor={fieldId(`texts.${key}`)}>{label}</AdminLabel>
      <textarea
        id={fieldId(`texts.${key}`)}
        rows={rows}
        value={form.texts[key]}
        disabled={!canEdit}
        onChange={(e) => set("texts", key, e.target.value)}
        className={cn(adminInputClass, "resize-y py-2.5 text-[14px] leading-relaxed transition-shadow")}
      />
    </div>
  );

  const tr = textLang === "fr" ? null : form.translations[textLang];
  const trArea = (lang: TrLang, key: TrKey, label: string, french: string, rows = 3, hint?: string) => {
    const value = form.translations[lang][key];
    return (
      <div className="flex flex-col gap-1.5">
        <AdminLabel htmlFor={fieldId(`tr.${key}`)}>{label}</AdminLabel>
        <textarea
          id={fieldId(`tr.${key}`)}
          rows={rows}
          value={value}
          placeholder={french}
          disabled={!canEdit}
          onChange={(e) => setTr(lang, { [key]: e.target.value })}
          className={cn(
            adminInputClass,
            "resize-y py-2.5 text-[14px] leading-relaxed transition-shadow",
            !value.trim() && "border-clay/60",
          )}
        />
        {!value.trim() && french.trim() ? (
          <p className="text-[12px] text-clay">Pas encore traduit : le contrat reprendra le texte français (en gris ci-dessus).</p>
        ) : (
          hint && <p className="text-[12px] text-stone">{hint}</p>
        )}
      </div>
    );
  };
  const missing = { en: untranslated(form, "en"), de: untranslated(form, "de") };

  const iconBtn =
    "flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-umber hover:text-ink disabled:opacity-35";
  const card = "flex flex-col gap-4 p-5";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto max-w-[680px] text-[13px] text-stone">
          Réglez le contrat à gauche, il se met à jour à droite. Cliquez sur une valeur surlignée du contrat pour aller au champ
          correspondant. Ces réglages servent au contrat pré-rempli joint aux demandes et au contrat vierge de la page Contact.
        </p>
        <button type="button" onClick={downloadPreview} className={adminSecondaryButtonClass}>
          Télécharger l'aperçu (Word, {textLang.toUpperCase()})
        </button>
        {canEdit && (
          <Button type="button" variant="clay" size="pillMd" onClick={save} disabled={saving || !anyDirty || badPrice}>
            {saving ? "Enregistrement…" : anyDirty ? "Enregistrer" : "Enregistré"}
          </Button>
        )}
      </div>
      {!canEdit && (
        <InfoNote>Seuls les administrateurs peuvent modifier le contrat. Vous pouvez le consulter et télécharger l'aperçu.</InfoNote>
      )}
      {badPrice && <InfoNote>Un prix n'est pas un nombre valide : corrigez-le avant d'enregistrer.</InfoNote>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        {/* ---------- Réglages ---------- */}
        <div className="flex flex-col gap-5">
          <AdminCard className={card}>
            <AdminH2>Propriétaire</AdminH2>
            <div className="grid grid-cols-[110px_1fr] gap-3">
              {field("owner", "civility", "Civilité")}
              {field("owner", "name", "Nom")}
            </div>
            {field("owner", "email", "E-mail", { type: "email" })}
            {field("owner", "siret", "N° SIRET", { hint: "Laissé vide, il n'apparaît pas." })}
            <div className="grid grid-cols-2 gap-3">
              {field("owner", "payableTo", "Ordre des chèques")}
              {field("owner", "signCity", "Ville de signature")}
            </div>
          </AdminCard>

          <AdminCard className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AdminH2>Coordonnées du gîte</AdminH2>
              <LinkedTo to="/admin/parametres" label="Coordonnées & carte" />
            </div>
            <div className="flex flex-col gap-1.5">
              <AdminLabel htmlFor={fieldId("site.phone")}>Téléphone</AdminLabel>
              <input
                id={fieldId("site.phone")}
                value={site.phone}
                disabled={!canEdit}
                onChange={(e) => (setSite({ ...site, phone: e.target.value }), setDirty((d) => ({ ...d, site: true })))}
                className={cn(adminInputClass, "py-2.5 text-[14px] transition-shadow")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <AdminLabel htmlFor={fieldId("site.address")}>Adresse (rue, code postal + ville)</AdminLabel>
              <input
                id={fieldId("site.address")}
                value={site.address}
                disabled={!canEdit}
                onChange={(e) => (setSite({ ...site, address: e.target.value }), setDirty((d) => ({ ...d, site: true })))}
                className={cn(adminInputClass, "py-2.5 text-[14px] transition-shadow")}
              />
            </div>
          </AdminCard>

          <AdminCard className={card}>
            <AdminH2>Classement meublé de tourisme</AdminH2>
            {field("classement", "number", "N° de la décision")}
            <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-3">
              {field("classement", "date", "Date de la décision", { type: "date" })}
              {field("classement", "stars", "Étoiles", { type: "number" })}
              {field("classement", "capacity", "Capacité", { type: "number" })}
            </div>
            <p className="text-[12px] text-stone">
              Le classement est valable 5 ans : pensez à le renouveler. Au-delà de la capacité, le supplément par personne s'applique.
            </p>
          </AdminCard>

          <AdminCard className={card}>
            <AdminH2>Paiement et dépôt de garantie</AdminH2>
            <div className="grid grid-cols-2 gap-3">
              {field("terms", "depositPercent", "Acompte", { type: "number", suffix: "%" })}
              {field("terms", "balanceDays", "Solde du loyer", { type: "number", suffix: "j. avant" })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {field("terms", "securityDeposit", "Dépôt de garantie", { type: "number", suffix: "€" })}
              {field("terms", "securityDepositMethod", "Versé…", { hint: "Ex. « en espèces »" })}
            </div>
            {field("terms", "paymentMethods", "Moyens de paiement de l'acompte", {
              hint: "{{beneficiaire}} est remplacé par l'ordre des chèques.",
            })}
          </AdminCard>

          <AdminCard className={card}>
            <AdminH2>Horaires et délais</AdminH2>
            <div className="grid grid-cols-2 gap-3">
              {field("terms", "checkIn", "Arrivée à partir de", { type: "number", suffix: "h" })}
              {field("terms", "checkOut", "Départ au plus tard", { type: "number", suffix: "h" })}
              {field("terms", "cancellationDays", "Annulation sans frais au-delà", { type: "number", suffix: "jours" })}
              {field("terms", "reminderDays", "Délai après relance du solde", { type: "number", suffix: "jours" })}
              {field("terms", "depositReturnDays", "Renvoi de la caution sous", { type: "number", suffix: "jours" })}
            </div>
            <p className="text-[12px] text-stone">
              « Annulation » : au-delà de ce délai, seul l'acompte est perdu ; en deçà, tout le loyer est dû.
            </p>
          </AdminCard>

          <AdminCard className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AdminH2>Prix des forfaits et options</AdminH2>
              <LinkedTo to="/admin/tarifs" label="Tarifs" />
            </div>
            <div className="flex flex-col">
              {pricing.extras
                .filter((x) => CONTRACT_EXTRAS.includes(x.id))
                .map((x) => {
                  const id = fieldId(`price.${x.id}`);
                  const v = prices[x.id] ?? "";
                  return (
                    <div key={x.id} className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0">
                      <label htmlFor={id} className="text-[13.5px] text-ink-soft">
                        {x.label.fr}
                        {x.unit.fr && <span className="text-stone"> ({x.unit.fr.replace(/^\/\s*/, "par ")})</span>}
                      </label>
                      <span className="whitespace-nowrap text-sm">
                        <input
                          id={id}
                          inputMode="decimal"
                          value={v}
                          disabled={!canEdit}
                          onChange={(e) => (setPrices({ ...prices, [x.id]: e.target.value }), setDirty((d) => ({ ...d, prices: true })))}
                          className={cn(
                            adminInputClass,
                            "w-[92px] rounded-[10px] px-2.5 py-1.5 text-right text-[14px] transition-shadow",
                            !isPrice(v) && "border-clay",
                          )}
                        />{" "}
                        €
                      </span>
                    </div>
                  );
                })}
            </div>
          </AdminCard>

          <AdminCard className={card}>
            <div className="flex flex-wrap items-center gap-3">
              <AdminH2 className="mr-auto">Textes et conditions générales</AdminH2>
              {canEdit && (
                <button type="button" onClick={resetTexts} className="text-[13px] font-semibold text-umber hover:text-ink">
                  Rétablir les textes d'origine
                </button>
              )}
              <LangSwitch value={textLang} onChange={setTextLang} />
            </div>
            <p className="text-[12.5px] text-stone">
              Le visiteur reçoit le contrat dans la langue du site qu'il a utilisé : français, anglais ou allemand. Les montants, les dates
              et les parties fixes du contrat se traduisent seuls ; les textes ci-dessous ont leur traduction dans les onglets EN et DE.
              {textLang === "fr" && " Quand vous modifiez un texte français, pensez à mettre à jour sa traduction."}
              {(missing.en > 0 || missing.de > 0) && (
                <span className="font-semibold text-clay">
                  {" "}
                  À traduire :{" "}
                  {TR_LANGS.filter((l) => missing[l] > 0)
                    .map((l) => `${missing[l]} texte${missing[l] > 1 ? "s" : ""} en ${LANG_NAME[l]}`)
                    .join(", ")}
                  .
                </span>
              )}
            </p>
            <div className="rounded-xl bg-sand px-3.5 py-3 text-[12.5px] text-umber">
              <p className="mb-2">Variables remplacées par les valeurs ci-dessus (cliquer pour copier) :</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(meta.variables).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    title={label}
                    onClick={() => navigator.clipboard?.writeText(`{{${k}}}`).then(() => toast.success(`{{${k}}} copié`))}
                    className="rounded-full border border-line-strong bg-cream px-2.5 py-1 font-mono text-[11.5px] text-ink hover:border-clay"
                  >
                    {`{{${k}}}`}
                  </button>
                ))}
              </div>
            </div>
            {!tr ? (
              <>
                {area("intro", "Introduction", 4)}
                {area("lodging", "Mentions sur le logement", 2)}
                {area("rentIncludes", "Ce que comprend le loyer", 3)}

                <AdminLabel>Articles, numérotés dans l'ordre</AdminLabel>
                {form.articles.map((a, i) => (
                  <div key={i} className="flex flex-col gap-2 rounded-xl border border-line-strong bg-sand/60 p-3">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-[12.5px] font-semibold text-clay">{i + 1}.</span>
                      <input
                        aria-label={`Titre de l'article ${i + 1}`}
                        value={a.title}
                        disabled={!canEdit}
                        onChange={(e) => setArticle(i, { title: e.target.value })}
                        className={cn(adminInputClass, "min-w-0 rounded-[10px] py-1.5 text-[14px] font-semibold")}
                      />
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            className={iconBtn}
                            disabled={i === 0}
                            onClick={() => moveArticle(i, -1)}
                            aria-label="Monter"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            className={iconBtn}
                            disabled={i === form.articles.length - 1}
                            onClick={() => moveArticle(i, 1)}
                            aria-label="Descendre"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            className={cn(iconBtn, "text-clay")}
                            disabled={form.articles.length === 1}
                            onClick={() => changeArticles((list) => list.filter((_, j) => j !== i))}
                            aria-label={`Supprimer l'article ${i + 1}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                    <textarea
                      id={fieldId(`article.${i}`)}
                      aria-label={`Texte de l'article ${i + 1}`}
                      rows={4}
                      value={a.text}
                      disabled={!canEdit}
                      onFocus={() =>
                        document.getElementById(`preview-article-${i}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
                      }
                      onChange={(e) => setArticle(i, { text: e.target.value })}
                      className={cn(adminInputClass, "resize-y rounded-[10px] py-2 text-[13.5px] leading-relaxed transition-shadow")}
                    />
                  </div>
                ))}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => changeArticles((list) => [...list, { title: list === form.articles ? "Nouvel article" : "", text: "" }])}
                    className={cn(adminSecondaryButtonClass, "self-start")}
                  >
                    <Plus className="size-4" /> Ajouter un article
                  </button>
                )}
              </>
            ) : (
              (() => {
                const lang = textLang as TrLang;
                return (
                  <>
                    {trArea(lang, "intro", "Introduction", form.texts.intro, 4)}
                    {trArea(lang, "lodging", "Mentions sur le logement", form.texts.lodging, 2)}
                    {trArea(lang, "rentIncludes", "Ce que comprend le loyer", form.texts.rentIncludes, 3)}
                    {trArea(
                      lang,
                      "paymentMethods",
                      "Moyens de paiement de l'acompte",
                      form.terms.paymentMethods,
                      2,
                      "{{beneficiaire}} est remplacé par l'ordre des chèques.",
                    )}
                    {trArea(lang, "securityDepositMethod", "Dépôt de garantie versé…", form.terms.securityDepositMethod, 1)}
                    <AdminLabel>Articles, dans l'ordre des articles français</AdminLabel>
                    <p className="-mt-2 text-[12px] text-stone">
                      Pour ajouter, retirer ou déplacer un article, passez sur l'onglet FR : les traductions suivent.
                    </p>
                    {form.articles.map((a, i) => {
                      const t = form.translations[lang].articles[i] ?? { title: "", text: "" };
                      const todo = (!t.title.trim() && a.title.trim()) || (!t.text.trim() && a.text.trim());
                      return (
                        <div key={i} className="flex flex-col gap-2 rounded-xl border border-line-strong bg-sand/60 p-3">
                          <div className="flex items-center gap-1.5">
                            <span className="shrink-0 text-[12.5px] font-semibold text-clay">{i + 1}.</span>
                            <input
                              aria-label={`Titre de l'article ${i + 1} en ${LANG_NAME[lang]}`}
                              value={t.title}
                              placeholder={a.title}
                              disabled={!canEdit}
                              onChange={(e) => setTrArticle(lang, i, { title: e.target.value })}
                              className={cn(adminInputClass, "min-w-0 rounded-[10px] py-1.5 text-[14px] font-semibold")}
                            />
                          </div>
                          <textarea
                            aria-label={`Texte de l'article ${i + 1} en ${LANG_NAME[lang]}`}
                            rows={4}
                            value={t.text}
                            placeholder={a.text}
                            disabled={!canEdit}
                            onChange={(e) => setTrArticle(lang, i, { text: e.target.value })}
                            className={cn(adminInputClass, "resize-y rounded-[10px] py-2 text-[13.5px] leading-relaxed transition-shadow")}
                          />
                          {todo && (
                            <p className="text-[12px] text-clay">Pas encore traduit : le contrat reprendra le texte français (en gris).</p>
                          )}
                        </div>
                      );
                    })}
                  </>
                );
              })()
            )}
          </AdminCard>
        </div>

        {/* ---------- Aperçu ---------- */}
        <div className="xl:sticky xl:top-6">
          <div className="mb-2 flex items-center justify-between gap-3 text-[12.5px] text-stone">
            <span className="font-semibold uppercase tracking-[0.5px] text-umber">Aperçu du contrat vierge</span>
            <span>
              {textLang === "fr"
                ? "Les champs du locataire sont remplis par chaque demande."
                : `Aperçu en français : « Télécharger l'aperçu » donne la version en ${LANG_NAME[textLang]}.`}
            </span>
          </div>
          <div className="max-h-[calc(100vh-150px)] overflow-y-auto rounded-2xl bg-[#E9E1CF] p-4 xl:p-5">
            <ContractPreview data={preview} />
          </div>
        </div>
      </div>

      {canEdit && anyDirty && (
        <div className="sticky bottom-4 z-10 flex justify-end">
          <Button type="button" variant="clay" size="pillMd" onClick={save} disabled={saving || badPrice} className="shadow-lg">
            {saving ? "Enregistrement…" : "Enregistrer les modifications"}
          </Button>
        </div>
      )}
    </div>
  );
}
