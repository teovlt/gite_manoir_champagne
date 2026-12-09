import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PageHero } from "@/components/site/page-hero";
import { Accent } from "@/components/site/ornaments";
import { Reveal } from "@/components/site/reveal";
import { SitePhoto } from "@/components/site/site-photo";
import { AvailabilityCalendar } from "@/components/site/availability-calendar";
import { contactUrl } from "@/components/site/form-controls";
import { useAvailability, usePageText, useSiteData } from "@/providers/site-data-provider";
import { usePageMeta } from "@/lib/use-page-meta";
import { formatPrice, formatSeasonRange, lines } from "@/lib/format";
import { useLang, useTr } from "@/lib/locale";
import { cn } from "@/lib/utils";

export function Tarifs() {
  const { t } = useTranslation();
  const lang = useLang();
  const tr = useTr();
  const text = usePageText("tarifs");
  const { pricing } = useSiteData().data;
  const blocks = useAvailability();
  // A season added in the admin shows once it has dates.
  const seasons = pricing.seasons.filter((s) => s.ranges.length > 0);
  const spaPrices = pricing.extras.filter((x) => x.id.startsWith("spa"));
  const extras = pricing.extras.filter((x) => !x.id.startsWith("spa"));
  const navigate = useNavigate();
  usePageMeta();

  // Name, e-mail and guests are collected on the contact page, pre-filled with the chosen stay.
  const choose = (arrivee: string, depart: string) => navigate(contactUrl({ arrivee, depart }, lang));

  return (
    <>
      <PageHero
        eyebrow={t("tarifs.eyebrow")}
        title={t("tarifs.title")}
        photoSlot="jardins.terrasse"
        sideSlots={["gite.hero", "gite.familiale"]}
        minHeight={400}
      />

      <section className="px-gutter pb-6 pt-16">
        <Reveal className="mx-auto flex max-w-[1100px] flex-wrap gap-10">
          <p className="flex-[1_1_320px] text-[15px] leading-[1.75] text-ink-soft">
            <strong>{t("tarifs.arrivals")}</strong>
            {lines(text("arrivals")).map((line) => (
              <span key={line}>
                <br />
                {line}
              </span>
            ))}
            <br />
            <span className="text-stone">{t("tarifs.otherDates")}</span>
          </p>
          <p className="flex-[1_1_320px] text-[15px] leading-[1.75] text-ink-soft">
            <strong>{t("tarifs.included")}</strong>
            <br />
            {text("included")}
          </p>
        </Reveal>
      </section>

      <section className="px-gutter pb-16 pt-10">
        <div className="mx-auto max-w-[1100px]">
          <h2 className="mb-3 font-serif text-[26px] font-medium">{t("tarifs.grid")}</h2>
          <Accent className="mb-5" />
          <Reveal className="overflow-x-auto rounded-[14px] border border-line">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-wheat text-ink">
                  <th className="px-5 py-3.5 font-semibold">{t("tarifs.formula")}</th>
                  {seasons.map((s) => (
                    <th key={s.id} className="px-4 py-3.5 text-right font-semibold">
                      {tr(s.name)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pricing.formulas.map((f, i) => (
                  <tr key={f.id} className={cn("border-t border-line transition-colors hover:bg-wheat/50", i % 2 === 1 && "bg-sand")}>
                    <td className="px-5 py-3.5">
                      <span className="font-semibold">{tr(f.name)}</span>
                      <span className="block text-[12.5px] text-stone">{tr(f.duration)}</span>
                    </td>
                    {seasons.map((s) => {
                      const p = f.prices[s.id];
                      return (
                        <td key={s.id} className="whitespace-nowrap px-4 py-3.5 text-right text-ink-soft">
                          {typeof p === "number" ? (
                            <strong className="font-serif text-[16px] font-semibold text-ink">{formatPrice(p, lang)}</strong>
                          ) : (
                            <span className="text-stone" title={t("tarifs.notOffered")}>
                              —<span className="sr-only"> {t("tarifs.notOffered")}</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
          <p className="mt-4 text-[13px] text-stone">{text("gridNote")}</p>

          <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
            {seasons.map((s, i) => (
              <Reveal key={s.id} delay={i * 70} className="rounded-[14px] border border-line px-5 py-4">
                <span className="text-xs font-semibold uppercase tracking-[0.5px] text-clay">{tr(s.name)}</span>
                <ul className="mt-1.5 text-[13px] text-ink-soft">
                  {s.ranges.map((r) => (
                    <li key={`${r.from}-${r.to}`}>{formatSeasonRange(r, lang)}</li>
                  ))}
                </ul>
                {tr(s.note) && <p className="mt-1 text-[12.5px] text-stone">{tr(s.note)}</p>}
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {spaPrices.length > 0 && (
        <section id="spa" className="px-gutter scroll-mt-24 pb-16">
          <Reveal className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-x-10 gap-y-6 rounded-[18px] bg-forest p-[clamp(20px,4vw,36px)] text-cream">
            <SitePhoto
              slot="jardins.spa"
              zoomable
              gallery={["jardins.spa", "jardins.pavillon-spa"]}
              className="aspect-[4/3] flex-[1_1_260px] rounded-[14px]"
            />
            <div className="flex-[2_1_360px]">
              <h2 className="mb-2 font-serif text-[26px] font-medium">{t("tarifs.spaTitle")}</h2>
              <p className="mb-5 text-[15px] leading-relaxed text-cream/85">{t("tarifs.spaText")}</p>
              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-2.5">
                {spaPrices.map((x) => (
                  <li key={x.id} className="flex items-baseline justify-between gap-3 rounded-xl bg-cream/[0.08] px-4 py-3">
                    <span className="text-[14px] text-cream/90">{t(`tarifs.spaDurations.${x.id}`, { defaultValue: tr(x.label) })}</span>
                    <strong className="font-serif text-xl font-semibold">{formatPrice(x.price, lang)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </section>
      )}

      <section className="px-gutter bg-sand pb-20 pt-12">
        <Reveal className="mx-auto grid max-w-[1100px] grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-10">
          <div>
            <h2 className="mb-4 font-serif text-[22px] font-medium">{t("tarifs.extras")}</h2>
            <ul className="flex flex-col gap-2.5 text-sm text-ink-soft">
              {extras.map((x, i) => (
                <li key={x.id} className={cn("flex justify-between gap-3", i < extras.length - 1 && "border-b border-line-strong pb-2")}>
                  <span>{tr(x.label)}</span>
                  <strong className="text-right">
                    {formatPrice(x.price, lang)}
                    {tr(x.unit) && ` ${tr(x.unit)}`}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-4 font-serif text-[22px] font-medium">{t("tarifs.terms")}</h2>
            <ul className="flex flex-col gap-3 text-sm text-ink-soft">
              {lines(text("terms")).map((line) => (
                <li key={line} className="flex gap-2.5 before:mt-[7px] before:size-1.5 before:shrink-0 before:rounded-full before:bg-sage">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

      <section id="disponibilites" className="px-gutter scroll-mt-24 py-20">
        <div className="mx-auto max-w-[1100px]">
          <Reveal>
            <h2 className="mb-3 text-center font-serif text-[26px] font-medium">{t("calendar.title")}</h2>
            <p className="mx-auto mb-9 max-w-[640px] text-center text-umber">{t("calendar.subtitle")}</p>
          </Reveal>
          <AvailabilityCalendar blocks={blocks} onRequest={choose} />
        </div>
      </section>
    </>
  );
}
