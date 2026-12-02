import { Fragment } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import type { ContractSettings, Extra } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Live preview of the blank rental contract, mirroring server/src/contract.js (the Word file stays
 * the reference: "Aperçu (Word)" downloads the exact document). Every value that comes from a
 * setting is clickable and brings the matching field into view.
 */

export interface PreviewData {
  settings: ContractSettings;
  extras: { id: string; label: string; price: number }[];
  phone: string;
  address: string;
}

/** Field ids of the admin form, as used by the inputs (`ct-…`). */
export const fieldId = (path: string) => `ct-${path.replace(/\./g, "-")}`;

const VAR_FIELDS: Record<string, string> = {
  acompte: "terms.depositPercent",
  solde_jours: "terms.balanceDays",
  caution: "terms.securityDeposit",
  mode_caution: "terms.securityDepositMethod",
  arrivee: "terms.checkIn",
  depart: "terms.checkOut",
  annulation_jours: "terms.cancellationDays",
  relance_jours: "terms.reminderDays",
  restitution_jours: "terms.depositReturnDays",
  menage: "price.menage",
  capacite: "classement.capacity",
  beneficiaire: "owner.payableTo",
  proprietaire: "owner.name",
};

const num = (v: unknown) =>
  Number(
    String(v ?? "")
      .replace(/\s/g, "")
      .replace(",", "."),
  ) || 0;
const euro = (n: number) =>
  `${n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).replace(/ | /g, " ")} €`;
const isoToFr = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? iso.split("-").reverse().join("/") : "");

export function contractVarValues(d: PreviewData): Record<string, string> {
  const t = d.settings.terms;
  return {
    acompte: `${num(t.depositPercent)} %`,
    solde_jours: String(num(t.balanceDays)),
    caution: euro(num(t.securityDeposit)),
    mode_caution: t.securityDepositMethod,
    arrivee: `${num(t.checkIn)} h`,
    depart: `${num(t.checkOut)} h`,
    annulation_jours: String(num(t.cancellationDays)),
    relance_jours: String(num(t.reminderDays)),
    restitution_jours: String(num(t.depositReturnDays)),
    menage: euro(d.extras.find((x) => x.id === "menage")?.price ?? 0),
    capacite: String(num(d.settings.classement.capacity)),
    beneficiaire: d.settings.owner.payableTo,
    proprietaire: d.settings.owner.name,
  };
}

function pick(path: string) {
  const el = document.getElementById(fieldId(path));
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
  el.classList.add("ring-[3px]", "ring-clay/50");
  setTimeout(() => el.classList.remove("ring-[3px]", "ring-clay/50"), 1400);
}

/** A value coming from a setting: highlighted, clicking it jumps to its field. */
function V({ field, children, className }: { field: string; children: React.ReactNode; className?: string }) {
  return (
    <span
      role="button"
      tabIndex={0}
      title="Cliquer pour modifier"
      onClick={() => pick(field)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(field))}
      className={cn(
        "cursor-pointer rounded-[3px] bg-[#FBEFE6] px-[2px] text-inherit decoration-[#BE6A45]/60 decoration-dotted underline-offset-2 transition-colors hover:bg-[#F6D9C6] hover:underline",
        className,
      )}
    >
      {children || <em className="text-[#B9B199]">vide</em>}
    </span>
  );
}

/** Text with {{variables}} replaced by clickable values; unknown variables stay visible in red. */
function Filled({ text, vars, field }: { text: string; vars: Record<string, string>; field?: string }) {
  const parts = String(text ?? "").split(/(\{\{\s*[a-z_]+\s*\}\})/g);
  const body = parts.map((part, i) => {
    const m = /^\{\{\s*([a-z_]+)\s*\}\}$/.exec(part);
    if (!m) return <Fragment key={i}>{part}</Fragment>;
    const key = m[1];
    return key in vars ? (
      <V key={i} field={VAR_FIELDS[key]}>
        {vars[key]}
      </V>
    ) : (
      <span key={i} className="rounded bg-red-100 px-1 text-red-700" title="Variable inconnue">
        {part}
      </span>
    );
  });
  // Clicking the plain text of an editable block jumps to its field too.
  return field ? (
    <span className="cursor-text rounded-[3px] hover:bg-[#FAF3E3]" onClick={(e) => e.target === e.currentTarget && pick(field)}>
      {body}
    </span>
  ) : (
    <>{body}</>
  );
}

const BLANK = "………… €";
const DATE = "__ / __ / 20__";

const Section = ({ n, title }: { n: string; title: string }) => (
  <h4 className="mt-3 mb-1.5 border-b border-[#BE6A45] pb-0.5 font-serif text-[11.5px] font-bold uppercase tracking-[0.5px] text-[#2B2A25]">
    <span className="mr-1.5 text-[#BE6A45]">{n}</span>
    {title}
  </h4>
);

const Page = ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
  <div className="flex min-h-[1060px] flex-col bg-white px-9 pt-8 pb-5 text-[10.5px] leading-[1.5] text-[#2B2A25] shadow-[0_2px_14px_rgba(43,42,37,0.12)]">
    <div className="flex-1">{children}</div>
    <div className="mt-4 flex justify-between gap-3 border-t border-[#D9CDB4] pt-1.5 text-[8.5px] text-[#6B675E]">{footer}</div>
  </div>
);

export function ContractPreview({ data }: { data: PreviewData }) {
  const { settings: s, extras } = data;
  const vars = contractVarValues(data);
  const stars = "★".repeat(Math.min(5, Math.max(1, num(s.classement.stars))));
  const capacity = num(s.classement.capacity);
  const date = isoToFr(s.classement.date);
  const ex = (id: string) => extras.find((x) => x.id === id);
  const price = (id: string) => {
    const x = ex(id);
    return x ? <V field={`price.${id}`}>{euro(x.price)}</V> : "—";
  };

  const cell = "border border-[#D9CDB4] px-1.5 py-[3px]";
  const rows: [React.ReactNode, React.ReactNode, string][] = [
    [
      <>
        <b>Forfait ménage de fin de séjour</b> (obligatoire)
      </>,
      price("menage"),
      "obligatoire",
    ],
    [
      <>
        <b>Taxe de séjour</b> (adultes de plus de 18 ans)
      </>,
      <>{price("taxe")} / adulte / nuit</>,
      "___ ad. × ___ n.",
    ],
    [
      <>
        <b>
          Supplément au-delà de <V field="classement.capacity">{capacity}</V> personnes
        </b>
      </>,
      <>{price("personne-sup")} / pers. / nuit</>,
      "___ p. × ___ n.",
    ],
    [
      <>
        Option <b>location de draps</b>
      </>,
      <>{price("draps")} / pers.</>,
      "☐ oui ☐ non ___ p.",
    ],
    [
      <>
        Option <b>linge de toilette</b> (drap de bain, serviette, gant)
      </>,
      <>{price("serviettes")} / pers.</>,
      "☐ oui ☐ non ___ p.",
    ],
    [
      <>
        Option <b>spa extérieur (jacuzzi)</b>
      </>,
      <>
        de {price("spa")} à {price("spa-2-semaines")}
      </>,
      "☐ oui ☐ non",
    ],
    [
      <>
        Option <b>forfait chauffage</b>
      </>,
      <>
        {price("chauffage-semaine")} sem. / {price("chauffage-weekend")} w.-e.
      </>,
      "☐ oui ☐ non",
    ],
    [
      <>
        Option <b>recharge de véhicule électrique</b>
      </>,
      <>{price("borne")} / recharge</>,
      "☐ oui ☐ non ___ ×",
    ],
    [
      <>
        Option <b>cheval au pré</b>
      </>,
      <>{price("cheval")} / cheval / jour</>,
      "☐ oui ☐ non ___ ×",
    ],
  ];

  const signatures = (
    <div className="mt-2 grid grid-cols-2 border border-[#D9CDB4]">
      <div className="border-r border-[#D9CDB4] p-2">
        <p className="text-[9.5px] font-bold tracking-[1px] text-[#BE6A45]">LE PROPRIÉTAIRE</p>
        <p>
          <V field="owner.name">{s.owner.name}</V> – fait à <V field="owner.signCity">{s.owner.signCity}</V>, le {DATE}
        </p>
        <p className="italic text-[#6B675E]">Signature :</p>
        <div className="h-7" />
      </div>
      <div className="p-2">
        <p className="text-[9.5px] font-bold tracking-[1px] text-[#BE6A45]">LE LOCATAIRE</p>
        <p>Nom : ……………… fait à ……………… le {DATE}</p>
        <p className="italic text-[#6B675E]">Signature précédée de « Lu et approuvé » :</p>
        <div className="h-7" />
      </div>
    </div>
  );

  const footer = (page: number) => (
    <>
      <span>
        Manoir de la Champagne
        {s.owner.siret && (
          <>
            {" "}
            · SIRET <V field="owner.siret">{s.owner.siret}</V>
          </>
        )}
        {s.classement.number && (
          <>
            {" "}
            · Meublé de tourisme {stars} n° <V field="classement.number">{s.classement.number}</V>
          </>
        )}
      </span>
      <span className="shrink-0">Paraphes : ____ / ____ · Page {page} / 2</span>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <Page footer={footer(1)}>
        <p className="text-center font-serif text-[20px] font-bold text-[#BE6A45]">Manoir de la Champagne</p>
        <p className="text-center text-[9.5px] tracking-[0.5px] text-[#6B675E]">
          Gîte rural · Meublé de tourisme classé <V field="classement.stars">{stars}</V> · <V field="classement.capacity">{capacity}</V>{" "}
          personnes · Millières (Manche)
        </p>
        <p className="mt-1.5 mb-2 text-center font-serif text-[13px] font-bold tracking-[2px]">CONTRAT DE LOCATION SAISONNIÈRE</p>
        <p className="text-justify italic">
          <Filled text={s.texts.intro} vars={vars} field="texts.intro" />
        </p>

        <Section n="1" title="Les parties" />
        <div className="grid grid-cols-2 border border-[#D9CDB4]">
          <div className="border-r border-[#D9CDB4] bg-[#F7F0E1] p-2">
            <p className="mb-0.5 text-[9.5px] font-bold tracking-[1px] text-[#BE6A45]">LE PROPRIÉTAIRE</p>
            <p>
              <b>Nom :</b> <V field="owner.civility">{s.owner.civility}</V> <V field="owner.name">{s.owner.name}</V>
            </p>
            <p>
              <b>Adresse :</b> <V field="site.address">{data.address}</V>
            </p>
            <p>
              <b>Téléphone :</b> <V field="site.phone">{data.phone}</V>
            </p>
            <p>
              <b>E-mail :</b> <V field="owner.email">{s.owner.email}</V>
            </p>
            {s.owner.siret && (
              <p>
                <b>SIRET :</b> <V field="owner.siret">{s.owner.siret}</V>
              </p>
            )}
          </div>
          <div className="p-2 text-[#6B675E]">
            <p className="mb-0.5 text-[9.5px] font-bold tracking-[1px] text-[#BE6A45]">LE LOCATAIRE</p>
            <p>
              <b className="text-[#2B2A25]">Nom, prénom :</b> rempli par la demande du site
            </p>
            <p>
              <b className="text-[#2B2A25]">Adresse :</b> ……………………………
            </p>
            <p>
              <b className="text-[#2B2A25]">Téléphone :</b> ……………………………
            </p>
            <p>
              <b className="text-[#2B2A25]">E-mail :</b> ……………………………
            </p>
          </div>
        </div>

        <Section n="2" title="Le logement, les dates et les occupants" />
        <p className="text-justify">
          <b>Logement :</b> gîte rural « Manoir de la Champagne », <V field="site.address">{data.address}</V>, meublé de tourisme classé{" "}
          <V field="classement.stars">{num(s.classement.stars)} étoile(s)</V> (<V field="classement.capacity">{capacity}</V> personnes)
          {date && (
            <>
              {" "}
              depuis le <V field="classement.date">{date}</V>
            </>
          )}
          . <Filled text={s.texts.lodging} vars={vars} field="texts.lodging" />
        </p>
        <p>
          <b>Arrivée :</b> le {DATE} à partir de <V field="terms.checkIn">{vars.arrivee}</V> · <b>Départ :</b> le {DATE} au plus tard à{" "}
          <V field="terms.checkOut">{vars.depart}</V> · <b>____ nuits</b>
        </p>
        <p>
          <b>Occupants :</b> ___ adulte(s), ___ enfant(s) de 2 à 17 ans, ___ enfant(s) de moins de 2 ans – total : ___ pers.
        </p>

        <Section n="3" title="Prix du séjour et modalités de paiement" />
        <table className="w-full border-collapse text-[9.5px]">
          <tbody>
            <tr className="bg-[#BE6A45] text-white">
              <td colSpan={4} className={cn(cell, "font-bold")}>
                A. HÉBERGEMENT <span className="font-normal italic">réglé avant l'arrivée</span>
              </td>
            </tr>
            <tr>
              <td className={cell}>
                <b>Loyer de l'hébergement</b> pour ____ nuits
              </td>
              <td className={cn(cell, "text-center")}>selon la période</td>
              <td className={cn(cell, "text-center")}>1 séjour</td>
              <td className={cn(cell, "text-right font-bold")}>{BLANK}</td>
            </tr>
            <tr className="bg-[#F7F0E1]">
              <td className={cell}>
                ↳{" "}
                <b className="text-[#BE6A45]">
                  Acompte de <V field="terms.depositPercent">{vars.acompte}</V> du loyer
                </b>{" "}
                – à la réservation
              </td>
              <td className={cn(cell, "text-center")}>
                <V field="terms.depositPercent">{vars.acompte}</V> du loyer
              </td>
              <td className={cn(cell, "text-center")}>—</td>
              <td className={cn(cell, "text-right font-bold")}>{BLANK}</td>
            </tr>
            <tr className="bg-[#F7F0E1]">
              <td className={cell}>
                ↳ <b>Solde du loyer</b> – avant le {DATE}
              </td>
              <td className={cn(cell, "text-center")}>loyer − acompte</td>
              <td className={cn(cell, "text-center")}>—</td>
              <td className={cn(cell, "text-right font-bold")}>{BLANK}</td>
            </tr>
            <tr className="bg-[#BE6A45] text-white">
              <td colSpan={4} className={cn(cell, "font-bold")}>
                B. FORFAITS, OPTIONS ET TAXE <span className="font-normal italic">réglés sur place, à l'arrivée au gîte</span>
              </td>
            </tr>
            {rows.map(([label, tarif, qty], i) => (
              <tr key={i}>
                <td className={cell}>{label}</td>
                <td className={cn(cell, "text-center")}>{tarif}</td>
                <td className={cn(cell, "text-center")}>{qty}</td>
                <td className={cn(cell, "text-right")}>{i === 0 ? price("menage") : BLANK}</td>
              </tr>
            ))}
            <tr className="bg-[#2B2A25] font-bold text-white">
              <td colSpan={3} className={cell}>
                COÛT TOTAL DU SÉJOUR (A + B)
              </td>
              <td className={cn(cell, "text-right")}>{BLANK}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-1 text-justify text-[9.5px]">
          <Filled text={s.texts.rentIncludes} vars={vars} field="texts.rentIncludes" />{" "}
          <b>
            Dépôt de garantie : <V field="terms.securityDeposit">{vars.caution}</V>{" "}
            <V field="terms.securityDepositMethod">{s.terms.securityDepositMethod}</V>
          </b>
          , remis à l'arrivée et restitué selon les conditions générales.
        </p>

        <Section n="4" title="Validation de la réservation" />
        <p className="text-justify">
          Cette proposition est valable jusqu'au <b>{DATE}</b>. Pour réserver, retournez avant cette date un exemplaire signé sur les 2
          pages et l'acompte de <b>{BLANK}</b> <Filled text={s.terms.paymentMethods} vars={vars} field="terms.paymentMethods" />. Passé
          cette date, la proposition est caduque.
        </p>
        {signatures}
      </Page>

      <Page footer={footer(2)}>
        <Section n="5" title="Conditions générales de location" />
        {s.articles.map((a, i) => (
          <p key={i} id={`preview-article-${i}`} className="mb-1.5 text-justify">
            <span
              role="button"
              tabIndex={0}
              onClick={() => pick(`article.${i}`)}
              onKeyDown={(e) => e.key === "Enter" && pick(`article.${i}`)}
              className="cursor-pointer font-bold text-[#BE6A45] hover:underline"
            >
              Article {i + 1} – {a.title || "sans titre"}.
            </span>{" "}
            <Filled text={a.text} vars={vars} field={`article.${i}`} />
          </p>
        ))}
        <Section n="6" title="Acceptation" />
        <p>
          Fait en deux exemplaires. Les parties déclarent avoir pris connaissance des 2 pages du présent contrat et de l'état descriptif du
          logement, et en accepter toutes les clauses.
        </p>
        {signatures}
      </Page>
    </div>
  );
}

/** Extras of the pricing that the contract uses, for the "linked prices" block. */
export const CONTRACT_EXTRAS = [
  "menage",
  "taxe",
  "personne-sup",
  "draps",
  "serviettes",
  "spa",
  "spa-3-nuits",
  "spa-semaine",
  "spa-2-semaines",
  "chauffage-weekend",
  "chauffage-semaine",
  "borne",
  "cheval",
];
export const usedInContract = (x: Pick<Extra, "id">) => CONTRACT_EXTRAS.includes(x.id);

/** Marks a value that is also printed in the rental contract (Tarifs, Coordonnées & carte). */
export const UsedInContract = ({ className }: { className?: string }) => (
  <Link
    to="/admin/contrat"
    title="Cette valeur figure aussi dans le contrat de location (contrat pré-rempli et contrat vierge). Vous pouvez la régler ici ou depuis la page Contrat de location, avec l'aperçu du contrat."
    aria-label="Utilisé dans le contrat de location"
    className={cn(
      "ml-1.5 inline-flex items-center gap-1 rounded-full bg-moss-light px-1.5 py-[1px] align-middle text-[10.5px] font-semibold normal-case tracking-normal text-forest hover:bg-sage/40",
      className,
    )}
  >
    <FileText className="size-3" aria-hidden="true" />
    Contrat
  </Link>
);
