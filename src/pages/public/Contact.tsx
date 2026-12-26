import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import { Mail, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/site/page-hero";
import { Accent } from "@/components/site/ornaments";
import { Reveal } from "@/components/site/reveal";
import { DirectionsPanel, ManorMap } from "@/components/site/lazy-map";
import { Field, TextAreaField, apiErrorKey, fieldInputClass, validateBooking } from "@/components/site/form-controls";
import { DateRangeField, GuestFields, GuestStepper } from "@/components/site/booking-fields";
import { telHref } from "@/components/site/site-footer";
import { useAvailability, usePageText, useSiteData } from "@/providers/site-data-provider";
import { usePageMeta } from "@/lib/use-page-meta";
import { ApiError, api } from "@/lib/api";
import { formatDay, formatPrice, nightsBetween } from "@/lib/format";
import { useLang, useLocalePath, useTr, type Lang } from "@/lib/locale";
import type { Extra } from "@/lib/types";
import { cn } from "@/lib/utils";

function describeDates(t: TFunction, lang: Lang, arrival: string, departure: string) {
  if (arrival && departure) return t("booking.datesFrom", { start: formatDay(arrival, lang), end: formatDay(departure, lang, true) });
  if (arrival) return t("booking.datesStart", { start: formatDay(arrival, lang, true) });
  return "";
}

const formBoxClass = cn(fieldInputClass, "h-12");

/** Options of the rental contract, with the pricing extras they are billed with. */
const OPTIONS = [
  { id: "draps", extras: ["draps"] },
  { id: "serviettes", extras: ["serviettes"] },
  { id: "spa", extras: ["spa", "spa-3-nuits", "spa-semaine", "spa-2-semaines"] },
  { id: "chauffage", extras: ["chauffage-weekend", "chauffage-semaine"] },
  { id: "borne", extras: ["borne"] },
  { id: "cheval", extras: ["cheval"] },
] as const;
type OptionId = (typeof OPTIONS)[number]["id"];

/** Same rule as the contract (server/src/contract.js): the spa and heating packages follow the length of the stay. */
function optionExtra(id: OptionId, extras: Extra[], nights: number | null) {
  const pick = (extraId: string) => extras.find((x) => x.id === extraId);
  if (id === "spa" && nights)
    return pick(nights <= 2 ? "spa" : nights <= 4 ? "spa-3-nuits" : nights <= 7 ? "spa-semaine" : "spa-2-semaines");
  if (id === "chauffage" && nights) return pick(nights >= 5 ? "chauffage-semaine" : "chauffage-weekend");
  const all = OPTIONS.find((o) => o.id === id)!
    .extras.map(pick)
    .filter((x): x is Extra => Boolean(x));
  return all.length > 1 ? { ...all.reduce((a, b) => (b.price < a.price ? b : a)), from: true } : all[0];
}

type Kind = "booking" | "question";

function ContactForm() {
  const { t } = useTranslation();
  const lang = useLang();
  const l = useLocalePath();
  const blocks = useAvailability();
  const [params] = useSearchParams();
  const fromBooking = Boolean(params.get("arrivee") || params.get("depart") || params.get("adultes"));

  const [kind, setKind] = useState<Kind>("booking");
  const tr = useTr();
  const { extras } = useSiteData().data.pricing;
  const empty = {
    nom: "",
    email: "",
    telephone: "",
    adresse: "",
    arrivee: "",
    depart: "",
    adultes: 2,
    enfants: 0,
    bebes: 0,
    options: [] as OptionId[],
    message: "",
    website: "",
  };
  const [v, setV] = useState(() => ({
    ...empty,
    arrivee: params.get("arrivee") ?? "",
    depart: params.get("depart") ?? "",
    adultes: Number(params.get("adultes")) || 2,
    enfants: Number(params.get("enfants")) || 0,
    message: params.get("message") ?? "",
  }));
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const set =
    (k: "nom" | "email" | "telephone" | "adresse" | "message" | "website") =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setV({ ...v, [k]: e.target.value });
  const booking = kind === "booking";
  const nights = v.arrivee && v.depart && v.depart > v.arrivee ? nightsBetween(v.arrivee, v.depart) : null;
  const toggleOption = (id: OptionId) =>
    setV((cur) => ({ ...cur, options: cur.options.includes(id) ? cur.options.filter((o) => o !== id) : [...cur.options, id] }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (booking) {
      if (!v.arrivee || !v.depart) return toast.error(t("contact.datesRequired"));
      const error = validateBooking(
        { arrivee: v.arrivee, depart: v.depart, adultes: String(v.adultes), enfants: String(v.enfants) },
        blocks,
      );
      if (error) return toast.error(t(error));
    }
    setSending(true);
    try {
      await api.post("/api/requests", {
        name: v.nom,
        email: v.email,
        message: v.message,
        website: v.website,
        lang,
        kind,
        ...(booking && {
          dates: describeDates(t, lang, v.arrivee, v.depart),
          arrival: v.arrivee,
          departure: v.depart,
          adults: v.adultes,
          children: v.enfants,
          babies: v.bebes,
          phone: v.telephone,
          address: v.adresse,
          options: v.options,
        }),
      });
      toast.success(t("booking.sent"));
      setSent(true);
      setV(empty);
    } catch (err) {
      const key = err instanceof ApiError ? apiErrorKey[err.message] : undefined;
      toast.error(t(key ?? "booking.error"));
    } finally {
      setSending(false);
    }
  };

  const tab = (id: Kind, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={kind === id}
      onClick={() => setKind(id)}
      className={cn(
        "flex-1 rounded-full px-4 py-2.5 text-[13px] font-semibold transition-colors",
        kind === id ? "bg-sage-dark text-cream" : "text-umber hover:text-ink",
      )}
    >
      {label}
    </button>
  );

  return (
    <form
      id="formulaire"
      onSubmit={submit}
      className="flex scroll-mt-28 flex-col gap-[18px] rounded-[18px] bg-sand p-[clamp(20px,4vw,32px)]"
    >
      <div role="radiogroup" aria-label={t("contact.kindLabel")} className="flex gap-1 rounded-full border border-line-strong bg-cream p-1">
        {tab("booking", t("contact.kindBooking"))}
        {tab("question", t("contact.kindQuestion"))}
      </div>
      <p className="rounded-xl border border-line-strong bg-cream px-3.5 py-2.5 text-xs leading-relaxed text-stone" aria-live="polite">
        {sent
          ? t("booking.sent")
          : !booking
            ? t("contact.noteQuestion")
            : fromBooking
              ? t("contact.notePrefilled")
              : t("contact.noteDefault")}
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-[18px]">
        <Field id="nom" label={t("contact.name")} type="text" required autoComplete="name" value={v.nom} onChange={set("nom")} />
        <Field id="email" label={t("contact.email")} type="email" required autoComplete="email" value={v.email} onChange={set("email")} />
      </div>
      {booking && (
        <>
          <DateRangeField
            blocks={blocks}
            arrival={v.arrivee}
            departure={v.depart}
            onChange={(arrivee, depart) => setV((cur) => ({ ...cur, arrivee, depart }))}
            boxClassName={formBoxClass}
            idPrefix="c"
            className="gap-x-[18px]"
          />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] gap-[18px]">
            <GuestFields
              adults={v.adultes}
              children={v.enfants}
              onChange={(adultes, enfants) => setV((cur) => ({ ...cur, adultes, enfants }))}
              boxClassName={formBoxClass}
              idPrefix="c"
            />
            <GuestStepper
              id="c-bebes"
              label={t("contact.babies")}
              value={v.bebes}
              min={0}
              max={4}
              onChange={(bebes) => setV((cur) => ({ ...cur, bebes }))}
              boxClassName={formBoxClass}
            />
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-[18px]">
            <Field
              id="telephone"
              label={t("contact.phone")}
              type="tel"
              required
              autoComplete="tel"
              value={v.telephone}
              onChange={set("telephone")}
            />
            <Field
              id="adresse"
              label={t("contact.postalAddress")}
              type="text"
              required
              autoComplete="street-address"
              placeholder={t("contact.addressPlaceholder")}
              value={v.adresse}
              onChange={set("adresse")}
            />
          </div>
          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-1 text-xs uppercase tracking-[0.5px] text-umber">{t("contact.optionsTitle")}</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-2">
              {OPTIONS.map(({ id }) => {
                const extra = optionExtra(id, extras, nights);
                if (!extra) return null;
                const checked = v.options.includes(id);
                const amount = formatPrice(extra.price, lang);
                return (
                  <label
                    key={id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border bg-cream px-3 py-2.5 text-[13px] transition-colors",
                      checked ? "border-sage-dark" : "border-line-strong hover:border-umber",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOption(id)}
                      className="size-4 shrink-0 accent-[var(--color-sage-dark)]"
                    />
                    <span className="min-w-0 flex-1 text-ink">{t(`contact.options.${id}`)}</span>
                    <span className="shrink-0 text-xs text-stone">
                      {"from" in extra ? t("contact.fromPrice", { price: amount }) : `${amount} ${tr(extra.unit)}`.trim()}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-stone">{t("contact.optionsHint")}</p>
          </fieldset>
        </>
      )}
      <TextAreaField id="message-c" label={t("contact.message")} rows={4} required value={v.message} onChange={set("message")} />
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={set("website")} />
      </div>
      <p className="text-xs text-stone">
        {booking && <>{t("contact.contractNote")} </>}
        {t("contact.consent")}{" "}
        <Link to={l("/confidentialite")} className="font-semibold text-clay">
          {t("contact.privacyLink")}
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="clay" size="pillMd" className="px-8" disabled={sending}>
          {sending ? t("contact.sending") : t("contact.send")}
        </Button>
        <a
          href={`/api/contrat-vierge.docx?lang=${lang}`}
          download
          className="flex items-center gap-1.5 text-xs tracking-[0.5px] text-umber hover:text-clay"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3v12" />
            <path d="M7 10l5 5 5-5" />
            <path d="M4 19h16" />
          </svg>
          {t("contact.pdf")}
        </a>
      </div>
    </form>
  );
}

export function Contact() {
  const { t } = useTranslation();
  const text = usePageText("contact");
  const { phone, address } = useSiteData().data.settings;
  const [street, city] = address.split(/,\s*/);
  const share = typeof window !== "undefined" ? window.location.origin : "";
  const lang = useLang();
  const { contract } = useSiteData().data;
  const checkIn = lang === "en" ? `${contract.checkIn % 12 || 12} ${contract.checkIn < 12 ? "am" : "pm"}` : lang === "de" ? `${contract.checkIn} Uhr` : `${contract.checkIn} h`;
  const steps = t("contact.steps", {
    returnObjects: true,
    percent: lang === "en" ? `${contract.depositPercent}%` : `${contract.depositPercent} %`,
    days: contract.balanceDays,
    deposit: formatPrice(contract.securityDeposit, lang),
    checkIn,
  }) as unknown as { title: string; text: string }[];
  usePageMeta();

  return (
    <>
      <PageHero
        eyebrow={t("contact.eyebrow")}
        title={t("contact.title")}
        photoSlot="jardins.porche"
        sideSlots={["jardins.nord-1", "gite.salle-a-manger"]}
        minHeight={380}
      />

      <section className="px-gutter py-20">
        <div className="mx-auto grid max-w-[1200px] gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <Reveal>
            <div className="flex flex-col gap-10 lg:sticky lg:top-28">
              <div>
                <h2 className="mb-4 font-serif text-2xl font-medium">{t("contact.owners")}</h2>
                <p className="text-[15px] leading-[1.8] text-ink-soft">{text("intro")}</p>
              </div>

              <ul className="flex flex-col divide-y divide-line rounded-[18px] border border-line-strong bg-cream text-[14.5px] text-ink">
                <li className="flex gap-3.5 px-5 py-4">
                  <MapPin className="mt-0.5 size-[18px] shrink-0 text-clay" aria-hidden="true" />
                  <span>
                    <span className="block text-xs uppercase tracking-[0.5px] text-stone">{t("contact.address")}</span>
                    {street}, {city}
                    <br />
                    Manche, {t("footer.region")}
                  </span>
                </li>
                <li className="flex gap-3.5 px-5 py-4">
                  <Phone className="mt-0.5 size-[18px] shrink-0 text-clay" aria-hidden="true" />
                  <span>
                    <span className="block text-xs uppercase tracking-[0.5px] text-stone">{t("contact.phone")}</span>
                    <a href={telHref(phone)} className="font-semibold text-clay">
                      {phone}
                    </a>
                  </span>
                </li>
                <li className="flex gap-3.5 px-5 py-4">
                  <Mail className="mt-0.5 size-[18px] shrink-0 text-clay" aria-hidden="true" />
                  <span>
                    <span className="block text-xs uppercase tracking-[0.5px] text-stone">{t("contact.email")}</span>
                    <a href="#formulaire" className="text-clay">
                      {t("contact.emailVia")}
                    </a>
                  </span>
                </li>
              </ul>

              <div>
                <h3 className="mb-2 font-serif text-xl font-medium">{t("contact.stepsTitle")}</h3>
                <Accent className="mb-6" />
                <ol className="flex flex-col">
                  {steps.map((step, i) => (
                    <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
                      {i < steps.length - 1 && <span className="absolute left-[15px] top-9 bottom-1 w-px bg-khaki" aria-hidden="true" />}
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sage-dark font-serif text-[15px] text-cream">
                        {i + 1}
                      </span>
                      <div className="pt-1">
                        <p className="text-[15px] font-semibold text-ink">{step.title}</p>
                        <p className="mt-1 text-[14px] leading-[1.7] text-ink-soft">{step.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(share)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-line-strong px-3.5 py-2 text-xs text-umber hover:border-clay hover:text-clay"
                >
                  {t("contact.shareFacebook")}
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent("Manoir de la Champagne")}&body=${encodeURIComponent(share)}`}
                  className="rounded-full border border-line-strong px-3.5 py-2 text-xs text-umber hover:border-clay hover:text-clay"
                >
                  {t("contact.shareEmail")}
                </a>
              </div>
            </div>
          </Reveal>

          <ContactForm />
        </div>
      </section>

      <section id="acces" className="flex scroll-mt-20 flex-wrap">
        <ManorMap className="aspect-[4/3] min-h-[340px] flex-[1_1_480px]" />
        <div className="px-gutter flex flex-[1_1_480px] flex-col justify-center gap-4 bg-sand py-16">
          <h2 className="font-serif text-2xl font-medium">{t("contact.howTo")}</h2>
          <Accent />
          <ul className="flex flex-col gap-3 text-[15px] text-ink-soft">
            <li>
              <strong>{t("contact.byCar")}&nbsp;:</strong> {text("byCar")}
            </li>
            <li>
              <strong>{t("contact.byTrain")}&nbsp;:</strong> {text("byTrain")}
            </li>
            <li>
              <strong>{t("contact.bySea")}&nbsp;:</strong> {text("bySea")}
            </li>
          </ul>
          <DirectionsPanel />
          <p className="mt-2 text-[13px] text-stone">{t("contact.planNote")}</p>
        </div>
      </section>
    </>
  );
}
