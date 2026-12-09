import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Expand } from "lucide-react";
import { Book } from "@/components/site/book";
import { PageHero } from "@/components/site/page-hero";
import { Accent } from "@/components/site/ornaments";
import { Reveal } from "@/components/site/reveal";
import { useLightbox } from "@/components/site/lightbox";
import { useSiteData } from "@/providers/site-data-provider";
import { usePageMeta } from "@/lib/use-page-meta";
import { useLocalePath } from "@/lib/locale";

const CLOTH = "#3e5639"; // forest
const FOIL = "#e4cd96";

/** The book opens on its own once it is on screen, so visitors see the cover swing. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

export function LivreDor() {
  const { t } = useTranslation();
  const l = useLocalePath();
  const lightbox = useLightbox();
  const [deskRef, onScreen] = useInView<HTMLDivElement>();
  usePageMeta();

  const pagesUrls = useSiteData().data.guestbook;
  const images = pagesUrls.map((url, i) => ({ url, alt: t("guestbook.pageAlt", { n: i + 1 }) }));

  const pages = images.map((img, i) => (
    <figure key={img.url} className="flex h-full items-center justify-center">
      <img
        src={img.url}
        alt={img.alt}
        loading={i < 4 ? "eager" : "lazy"}
        draggable={false}
        className="max-h-full max-w-full object-contain mix-blend-multiply"
      />
    </figure>
  ));

  return (
    <>
      <PageHero
        eyebrow={t("guestbook.eyebrow")}
        title={t("guestbook.title")}
        subtitle={t("guestbook.subtitle", { count: pagesUrls.length })}
        photoSlot="accueil.hero"
        sideSlots={["gite.hero-3", "jardins.hero-2"]}
        minHeight={380}
      />

      <section className="px-gutter overflow-x-clip bg-sand py-14 md:overflow-x-visible md:py-20">
        <Reveal className="mx-auto mb-10 max-w-[680px] text-center">
          <p className="text-[15px] leading-[1.75] text-ink-soft">{t("guestbook.intro")}</p>
        </Reveal>
        <div
          ref={deskRef}
          className="mx-auto min-h-[min(640px,calc(100svh-160px))] max-w-[1100px] md:min-h-[calc(min(720px,100svh-200px)+20px)]"
        >
          {onScreen && (
            <Book
              cloth={CLOTH}
              foil={FOIL}
              title={t("guestbook.bookTitle")}
              author="Manoir de la Champagne"
              series={t("guestbook.bookTitle")}
              runningHead="Manoir de la Champagne"
              blurb={t("guestbook.blurb")}
              closeOnOutside={false}
              labels={{ next: t("guestbook.next"), prev: t("guestbook.prev") }}
              buttons
              pages={pages}
              front={
                <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8a8072]">Millières · Manche</p>
                  <p className="font-serif text-3xl leading-tight text-[#221e19]">{t("guestbook.bookTitle")}</p>
                  <span className="h-px w-12 bg-[#221e19]/30" />
                  <p className="font-serif italic">Manoir de la Champagne</p>
                </div>
              }
              back={
                <div className="flex h-full flex-col items-center justify-center gap-3 px-2 text-center">
                  <p className="font-serif text-xl italic text-[#221e19]">{t("guestbook.endTitle")}</p>
                  <p className="text-[14px] leading-relaxed">{t("guestbook.endText")}</p>
                </div>
              }
            />
          )}
        </div>
        <p className="mx-auto mt-8 max-w-[640px] text-center text-[13px] text-stone">{t("guestbook.hint")}</p>
      </section>

      <section className="px-gutter py-16">
        <div className="mx-auto max-w-[1100px]">
          <h2 className="mb-3 font-serif text-[26px] font-medium">{t("guestbook.allPages")}</h2>
          <Accent className="mb-6" />
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-4">
            {images.map((img, i) => (
              <li key={img.url}>
                <button
                  type="button"
                  onClick={() => lightbox.open(images, i)}
                  className="group relative flex aspect-[5/7] w-full items-center justify-center overflow-hidden rounded-[6px] border border-line bg-[#f3ecdd] p-1.5 shadow-[0_2px_6px_rgba(43,42,37,0.06)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_10px_22px_rgba(43,42,37,0.14)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-sage/50"
                  aria-label={t("guestbook.open", { n: i + 1 })}
                >
                  <img src={img.url} alt="" loading="lazy" className="max-h-full max-w-full object-contain mix-blend-multiply" />
                  <span className="absolute bottom-1.5 right-1.5 rounded-full bg-cream/90 p-1 text-clay opacity-0 transition-opacity group-hover:opacity-100">
                    <Expand className="size-3.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[15px]">
            <Link to={l("/avis")} className="group inline-flex items-center gap-2 font-semibold text-clay">
              {t("guestbook.toReviews")}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <Link to={l("/contact")} className="group inline-flex items-center gap-2 font-semibold text-clay">
              {t("guestbook.toContact")}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
