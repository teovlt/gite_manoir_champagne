import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/site/reveal";
import { useLocalePath } from "@/lib/locale";

/** Scanned pages of the guestbook kept at the house (public/photos/livre-dor), the pen drawing of the porch first. */
export const GUESTBOOK_PAGES = [44, ...Array.from({ length: 46 }, (_, i) => i + 1).filter((n) => n !== 44)].map(
  (n) => `/photos/livre-dor/${String(n).padStart(2, "0")}.webp`,
);

/** Small banner pointing to the guestbook, closing the reviews page. */
export function GuestbookBanner() {
  const { t } = useTranslation();
  const l = useLocalePath();
  const thumbs = [GUESTBOOK_PAGES[1], GUESTBOOK_PAGES[0], GUESTBOOK_PAGES[5]];
  return (
    <section className="px-gutter py-14">
      <Reveal className="mx-auto max-w-[960px]">
        <Link
          to={l("/livre-d-or")}
          className="group flex flex-col items-center gap-x-10 gap-y-6 rounded-[18px] border border-line bg-sand px-[clamp(20px,4vw,40px)] py-7 transition-[border-color,box-shadow] hover:border-khaki hover:shadow-[0_10px_28px_rgba(43,42,37,0.1)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-sage/50 sm:flex-row"
        >
          <span className="relative h-[120px] w-[150px] shrink-0" aria-hidden="true">
            {thumbs.map((src, i) => (
              <img
                key={src}
                src={src}
                alt=""
                loading="lazy"
                className="absolute top-0 h-[120px] w-[86px] rounded-[3px] border border-line bg-[#f3ecdd] object-cover shadow-[0_4px_12px_rgba(43,42,37,0.14)] transition-transform duration-500 group-hover:-translate-y-1"
                style={{ left: i * 32, rotate: `${(i - 1) * 7}deg`, zIndex: i === 1 ? 2 : 1 }}
              />
            ))}
          </span>
          <span className="flex flex-1 flex-col gap-1.5 text-center sm:text-left">
            <span className="text-xs font-semibold uppercase tracking-[1px] text-clay">{t("guestbook.eyebrow")}</span>
            <span className="font-serif text-[22px] font-medium leading-snug text-ink">{t("guestbook.bannerTitle")}</span>
            <span className="text-[14px] text-taupe">{t("guestbook.bannerText", { count: GUESTBOOK_PAGES.length })}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-[13px] font-semibold text-cream transition-colors group-hover:bg-[#a5583a]">
            {t("guestbook.bannerCta")}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </Link>
      </Reveal>
    </section>
  );
}
