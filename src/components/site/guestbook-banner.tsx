import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useLocalePath } from "@/lib/locale";
import { useSiteData } from "@/providers/site-data-provider";
import { cn } from "@/lib/utils";

/** Card pointing to the guestbook, next to the Google and Abritel scores on the reviews page. */
export function GuestbookCard({ className }: { className?: string }) {
  const { t } = useTranslation();
  const l = useLocalePath();
  const pages = useSiteData().data.guestbook;
  if (!pages.length) return null;
  // Three pages fanned out, the first one on top.
  const thumbs = [pages[1], pages[0], pages[2]].filter(Boolean);
  return (
    <Link
      to={l("/livre-d-or")}
      className={cn(
        "group grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 rounded-[18px] border border-khaki text-left sm:flex sm:flex-col sm:gap-2 sm:text-center bg-[#f6efe1] px-5 py-5 text-ink shadow-[0_6px_24px_rgba(43,42,37,0.06)] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:text-ink hover:shadow-[0_14px_30px_rgba(43,42,37,0.12)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-sage/50",
        className,
      )}
    >
      <span className="relative row-span-3 h-[68px] w-[92px] shrink-0 sm:mb-1" aria-hidden="true">
        {thumbs.map((src, i) => (
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            className="absolute top-0 h-[68px] w-[49px] rounded-[2px] border border-line bg-[#f3ecdd] object-cover shadow-[0_3px_8px_rgba(43,42,37,0.16)] transition-transform duration-500 group-hover:-translate-y-1"
            style={{ left: i * 21, rotate: `${(i - 1) * 7}deg`, zIndex: src === pages[0] ? 2 : 1 }}
          />
        ))}
      </span>
      <span className="font-serif text-[24px] font-medium leading-none">{t("guestbook.eyebrow")}</span>
      <span className="text-[12.5px] leading-snug text-stone">{t("guestbook.subtitle", { count: pages.length })}</span>
      <span className="text-[11px] font-semibold uppercase sm:mt-auto tracking-[1px] text-clay transition-colors group-hover:text-rust">
        {t("guestbook.bannerCta")} →
      </span>
    </Link>
  );
}
