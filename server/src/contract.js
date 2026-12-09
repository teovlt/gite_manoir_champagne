import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  TabStopType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { quoteStay } from "./pricing.js";

/**
 * Contrat de location saisonnière (Word), rempli avec une demande de réservation du site.
 * Sans demande, on obtient le contrat vierge. Le loyer vient de la grille par saison (admin › Tarifs),
 * ou du montant fixé par les propriétaires sur la demande ; acompte, solde et total en découlent.
 */

/** Hour as written in a French contract: 16 → "16 h". */
const hour = (h) => `${h} h`;
const isoToFr = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? iso.split("-").reverse().join("/") : "");

/** Values that the texts of the contract can use as {{variable}}. */
export function contractVars(settings, pricing) {
  const t = settings.terms;
  const cleaning = pricing.extras.find((x) => x.id === "menage")?.price ?? 0;
  return {
    acompte: `${t.depositPercent} %`,
    solde_jours: String(t.balanceDays),
    caution: price(t.securityDeposit),
    mode_caution: t.securityDepositMethod,
    arrivee: hour(t.checkIn),
    depart: hour(t.checkOut),
    annulation_jours: String(t.cancellationDays),
    relance_jours: String(t.reminderDays),
    restitution_jours: String(t.depositReturnDays),
    menage: price(cleaning),
    capacite: String(settings.classement.capacity),
    beneficiaire: settings.owner.payableTo,
    proprietaire: settings.owner.name,
  };
}

/** Replaces {{variable}}; unknown ones stay visible so a typo shows in the preview. */
export const fillVars = (text, vars) => String(text ?? "").replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k) => vars[k] ?? m);

/** Variables offered in the admin screen, with their meaning. */
export const CONTRACT_VARIABLES = {
  acompte: "Acompte en % (ex. 30 %)",
  solde_jours: "Délai du solde, en jours avant l'arrivée",
  caution: "Montant du dépôt de garantie",
  mode_caution: "Mode de versement du dépôt de garantie",
  arrivee: "Heure d'arrivée",
  depart: "Heure de départ",
  annulation_jours: "Délai d'annulation, en jours",
  relance_jours: "Délai laissé après une relance du solde, en jours",
  restitution_jours: "Délai de restitution du dépôt, en jours",
  menage: "Prix du forfait ménage (page Tarifs)",
  capacite: "Capacité du classement",
  beneficiaire: "Ordre des chèques",
  proprietaire: "Nom du propriétaire",
};

const cleanText = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : null);
const cleanInt = (v, min, max) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null;
};
const cleanMoney = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
};

/**
 * Contract settings field by field over the defaults: a missing or invalid value keeps the default,
 * so stored settings stay complete when new fields are added.
 */
export function normalizeContract(input, defaults) {
  const i = input ?? {};
  const keep = (group, key, value) => value ?? defaults[group][key];
  const str = (group, key, max) => keep(group, key, cleanText(i[group]?.[key], max));
  const int = (group, key, min, max) => keep(group, key, cleanInt(i[group]?.[key], min, max));
  const date = i.classement?.date;
  const articles = Array.isArray(i.articles)
    ? i.articles
        .map((a) => ({ title: cleanText(a?.title, 120) ?? "", text: cleanText(a?.text, 3000) ?? "" }))
        .filter((a) => a.title || a.text)
        .slice(0, 25)
    : null;
  return {
    owner: {
      civility: str("owner", "civility", 30),
      name: str("owner", "name", 120),
      email: str("owner", "email", 200),
      siret: str("owner", "siret", 40),
      payableTo: str("owner", "payableTo", 120),
      signCity: str("owner", "signCity", 80),
    },
    classement: {
      number: str("classement", "number", 60),
      date: date === "" || /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date : defaults.classement.date,
      stars: int("classement", "stars", 1, 5),
      capacity: int("classement", "capacity", 1, 50),
    },
    terms: {
      depositPercent: int("terms", "depositPercent", 0, 100),
      balanceDays: int("terms", "balanceDays", 0, 365),
      securityDeposit: keep("terms", "securityDeposit", cleanMoney(i.terms?.securityDeposit)),
      securityDepositMethod: str("terms", "securityDepositMethod", 80),
      checkIn: int("terms", "checkIn", 0, 23),
      checkOut: int("terms", "checkOut", 0, 23),
      cancellationDays: int("terms", "cancellationDays", 0, 365),
      reminderDays: int("terms", "reminderDays", 0, 90),
      depositReturnDays: int("terms", "depositReturnDays", 0, 90),
      paymentMethods: str("terms", "paymentMethods", 400),
    },
    texts: {
      intro: str("texts", "intro", 1500),
      lodging: str("texts", "lodging", 500),
      rentIncludes: str("texts", "rentIncludes", 800),
    },
    articles: articles?.length ? articles : defaults.articles,
  };
}

/** What the public pages need (booking steps on the Contact page). */
export const publicContract = (cs) => ({
  depositPercent: cs.terms.depositPercent,
  balanceDays: cs.terms.balanceDays,
  securityDeposit: cs.terms.securityDeposit,
  checkIn: cs.terms.checkIn,
  capacity: cs.classement.capacity,
});

/** Options proposed in the contact form, mapped to the extras of the pricing. */
export const CONTRACT_OPTIONS = ["draps", "serviettes", "spa", "chauffage", "borne", "cheval"];

// Palette du site
const TERRA = "BE6A45";
const CREAM = "F7F0E1";
const CREAM2 = "F1E6CC";
const INK = "2B2A25";
const GREY = "6B675E";
const LINE = "D9CDB4";

const BODY = "Calibri";
const HEAD = "Cambria";
const SZ = 19; // 9,5 pt
const SZS = 17; // 8,5 pt
const W = 11906 - 2 * 794; // A4, marges 1,4 cm

const r = (text, o = {}) => new TextRun({ text, font: BODY, size: SZ, color: INK, ...o });
const b = (text, o = {}) => r(text, { bold: true, ...o });
const p = (children, o = {}) => new Paragraph({ children, spacing: { after: 40, line: 250 }, ...o });

const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const thin = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const thinBorders = { top: thin, bottom: thin, left: thin, right: thin };

const euro = (n) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ | /g, " ")} €`;
const price = (n) => (Number.isInteger(n) ? `${n} €` : euro(n));
const BLANK = "………… €";
const DATE_BLANK = "____ / ____ / 20____";
const frDate = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${d.toLocaleDateString("fr-FR", { weekday: "long", timeZone: "UTC" })} ${d.toLocaleDateString("fr-FR", { timeZone: "UTC" })}`;
};
const nightsBetween = (a, d) => Math.round((Date.parse(d) - Date.parse(a)) / 86400000);

function section(num, title, pageBreakBefore = false) {
  return new Paragraph({
    keepNext: true,
    pageBreakBefore,
    spacing: { before: 90, after: 50 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: TERRA, space: 2 } },
    children: [
      new TextRun({ text: `${num}  `, font: HEAD, size: 21, bold: true, color: TERRA }),
      new TextRun({ text: title.toUpperCase(), font: HEAD, size: 21, bold: true, color: INK, characterSpacing: 10 }),
    ],
  });
}

function cell(runs, width, o = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    margins: { top: 35, bottom: 35, left: 90, right: 90 },
    verticalAlign: VerticalAlign.CENTER,
    borders: thinBorders,
    shading: o.fill ? { type: ShadingType.CLEAR, color: "auto", fill: o.fill } : undefined,
    columnSpan: o.span,
    children: [new Paragraph({ alignment: o.align, spacing: { after: 0 }, children: typeof runs === "string" ? [r(runs)] : runs })],
  });
}

/** Rows of part B, computed from the live pricing and the request (or left blank). */
function arrivalLines(pricing, q, capacity) {
  const extra = (id) => pricing.extras.find((x) => x.id === id);
  const fr = (x) => x?.label?.fr ?? "";
  const nights = q?.nights ?? null;
  const people = q ? q.adults + q.children : null; // les bébés ne paient ni linge ni supplément
  const chosen = (id) => q?.options.includes(id);
  const lines = [];
  let total = 0;
  let variable = false;
  const add = (label, tarif, qty, amount) => {
    if (typeof amount === "number") total += amount;
    lines.push({ label, tarif, qty, amount: typeof amount === "number" ? euro(amount) : amount });
  };
  const box = (id) => (q ? (chosen(id) ? "☒ oui" : "☐ non") : "☐ oui  ☐ non");

  const menage = extra("menage")?.price ?? 0;
  add([b("Forfait ménage de fin de séjour"), r(" (obligatoire)")], price(menage), "obligatoire", menage);

  const taxe = extra("taxe")?.price ?? 0;
  add(
    [b("Taxe de séjour"), r(" (adultes de plus de 18 ans)")],
    `${price(taxe)} / adulte / nuit`,
    q ? `${q.adults} ad. × ${nights} n.` : "___ ad. × ___ n.",
    q ? Math.round(taxe * q.adults * nights * 100) / 100 : BLANK,
  );

  const sup = extra("personne-sup")?.price ?? 15;
  const beyond = q ? Math.max(0, people - capacity) : null;
  add(
    [b(`Supplément au-delà de ${capacity} personnes`)],
    `${price(sup)} / pers. / nuit`,
    q ? (beyond ? `${beyond} p. × ${nights} n.` : "—") : "___ p. × ___ n.",
    q ? (beyond ? beyond * sup * nights : "—") : BLANK,
  );

  const perPerson = (id, label, detail) => {
    const x = extra(id);
    if (!x) return;
    add(
      [r("Option "), b(label), r(detail ?? "")],
      `${price(x.price)} / pers.`,
      q ? (chosen(id) ? `☒ oui   ${people} p.` : "☐ non") : "☐ oui  ☐ non   ___ p.",
      q ? (chosen(id) ? x.price * people : "—") : BLANK,
    );
  };
  perPerson("draps", "location de draps");
  perPerson("serviettes", "linge de toilette", " (drap de bain, serviette, gant)");

  const spaPrices = ["spa", "spa-3-nuits", "spa-semaine", "spa-2-semaines"]
    .map((id) => extra(id)?.price)
    .filter((n) => typeof n === "number");
  const spaRange = () => (spaPrices.length ? `de ${price(Math.min(...spaPrices))} à ${price(Math.max(...spaPrices))}` : "selon la durée");
  // Spa and heating: the variant follows the length of the stay.
  const spaId = nights === null ? null : nights <= 2 ? "spa" : nights <= 4 ? "spa-3-nuits" : nights <= 7 ? "spa-semaine" : "spa-2-semaines";
  const spa = spaId && extra(spaId);
  add(
    [r("Option "), b("spa extérieur (jacuzzi)"), r(spa ? ` – ${fr(spa).replace(/^Spa\s*·\s*/i, "")}` : "")],
    spa ? price(spa.price) : spaRange(),
    box("spa"),
    q ? (chosen("spa") && spa ? spa.price : "—") : BLANK,
  );
  const heatId = nights === null ? null : nights >= 5 ? "chauffage-semaine" : "chauffage-weekend";
  const heat = heatId && extra(heatId);
  add(
    [r("Option "), b("forfait chauffage"), r(heat ? (heatId === "chauffage-semaine" ? " (semaine)" : " (week-end)") : "")],
    heat
      ? price(heat.price)
      : `${price(extra("chauffage-semaine")?.price ?? 85)} sem. / ${price(extra("chauffage-weekend")?.price ?? 40)} w.-e.`,
    box("chauffage"),
    q ? (chosen("chauffage") && heat ? heat.price : "—") : BLANK,
  );

  const borne = extra("borne");
  if (borne) {
    if (q && chosen("borne")) variable = true;
    add(
      [r("Option "), b("recharge de véhicule électrique")],
      `${price(borne.price)} / recharge`,
      q ? box("borne") : "☐ oui  ☐ non   ___ ×",
      q ? (chosen("borne") ? "selon usage" : "—") : BLANK,
    );
  }
  const cheval = extra("cheval");
  if (cheval) {
    if (q && chosen("cheval")) variable = true;
    add(
      [r("Option "), b("cheval au pré")],
      `${price(cheval.price)} / cheval / jour`,
      q ? box("cheval") : "☐ oui  ☐ non   ___ ×",
      q ? (chosen("cheval") ? "selon nombre" : "—") : BLANK,
    );
  }

  return { lines, sum: total, variable, total: q ? `${euro(total)}${variable ? " +" : ""}` : BLANK };
}

function signatures(owner) {
  const half = W / 2;
  const col = (who, children) =>
    new TableCell({
      width: { size: half, type: WidthType.DXA },
      margins: { top: 60, bottom: 60, left: 120, right: 120 },
      borders: thinBorders,
      children: [
        new Paragraph({ spacing: { after: 30 }, children: [b(who, { color: TERRA, size: 18, characterSpacing: 20 })] }),
        ...children,
      ],
    });
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [half, half],
    rows: [
      new TableRow({
        children: [
          col("LE PROPRIÉTAIRE", [
            p([r(`${owner.name} – fait à ${owner.signCity}, le ${DATE_BLANK}`)]),
            p([r("Signature :", { size: SZS, italics: true, color: GREY })]),
            new Paragraph({ spacing: { after: 160 }, children: [] }),
          ]),
          col("LE LOCATAIRE", [
            p([r("Nom : ……………………… fait à ……………… le __ / __ / 20__")]),
            p([r("Signature précédée de la mention manuscrite « Lu et approuvé » :", { size: SZS, italics: true, color: GREY })]),
            new Paragraph({ spacing: { after: 160 }, children: [] }),
          ]),
        ],
      }),
    ],
  });
}

function art(n, title, text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 55, line: 245 },
    children: [b(`Article ${n} – ${title}. `, { color: TERRA }), r(text)],
  });
}

/**
 * @param {object} pricing  current pricing setting ({ extras: [...] })
 * @param {object|null} request  booking request of the site, or null for the blank contract
 * @returns {Promise<Buffer>} the .docx file
 */
export async function buildContract({ pricing, settings: cs, site, request = null }) {
  const vars = contractVars(cs, pricing);
  const fill = (t) => fillVars(t, vars);
  const stars = "★".repeat(cs.classement.stars);
  const classementDate = isoToFr(cs.classement.date);
  const q =
    request && request.arrival && request.departure
      ? {
          nights: nightsBetween(request.arrival, request.departure),
          adults: request.adults ?? 0,
          children: request.children ?? 0,
          babies: request.babies ?? 0,
          options: Array.isArray(request.options) ? request.options : [],
        }
      : null;
  // Rent: set by the owners on the request, otherwise worked out from the price list.
  const quote = q ? quoteStay(pricing, request.arrival, request.departure) : null;
  const rent = q ? (typeof request.rent === "number" ? request.rent : (quote?.total ?? null)) : null;
  const rentLabel = typeof request?.rent === "number" ? "tarif convenu" : (quote?.label ?? "selon la période");
  const deposit = rent === null ? null : Math.round(rent * cs.terms.depositPercent) / 100;
  const balanceDate = q
    ? isoToFr(new Date(Date.parse(`${request.arrival}T12:00:00Z`) - cs.terms.balanceDays * 86400000).toISOString().slice(0, 10))
    : "";
  const amount = (n) => (n === null ? BLANK : euro(n));
  const dots = "…………………………………………………………";
  const v = (value, blank = dots) => (value ? r(value) : r(blank));

  // ---------- 1. Parties ----------
  const half = W / 2;
  const partyCol = (title, fill, lines) =>
    new TableCell({
      width: { size: half, type: WidthType.DXA },
      margins: { top: 60, bottom: 60, left: 120, right: 120 },
      borders: thinBorders,
      shading: fill ? { type: ShadingType.CLEAR, color: "auto", fill } : undefined,
      children: [
        new Paragraph({ spacing: { after: 40 }, children: [r(title, { bold: true, color: TERRA, size: 18, characterSpacing: 20 })] }),
        ...lines.map(([k, value]) => new Paragraph({ spacing: { after: 30 }, children: [b(k ? `${k} : ` : ""), value] })),
      ],
    });
  const addressLines = (request?.address ?? "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const tenantAddress = addressLines.length
    ? addressLines.map((line, i) => [i ? "" : "Adresse", r(line)])
    : [
        ["Adresse", r(dots + "……")],
        ["", r(dots + "………………")],
      ];
  const parties = new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [half, half],
    rows: [
      new TableRow({
        children: [
          partyCol("LE PROPRIÉTAIRE", CREAM, [
            ["Nom", r(`${cs.owner.civility} ${cs.owner.name}`.trim())],
            ["Adresse", r(site.address)],
            ["Téléphone", r(site.phone)],
            ["E-mail", r(cs.owner.email)],
            ...(cs.owner.siret ? [["SIRET", r(cs.owner.siret)]] : []),
          ]),
          partyCol("LE LOCATAIRE", null, [
            ["Nom, prénom", v(request?.name)],
            ...tenantAddress,
            ["Téléphone", v(request?.phone)],
            ["E-mail", v(request?.email)],
          ]),
        ],
      }),
    ],
  });

  // ---------- 2. Logement ----------
  const logement = [
    p(
      [
        b("Logement : "),
        r(
          `gîte rural « Manoir de la Champagne », ${site.address}, meublé de tourisme classé ${cs.classement.stars} étoile${cs.classement.stars > 1 ? "s" : ""} (${cs.classement.capacity} personnes)${classementDate ? ` depuis le ${classementDate}` : ""}. ${fill(cs.texts.lodging)}`.trim(),
        ),
      ],
      { alignment: AlignmentType.JUSTIFIED },
    ),
    p([
      b("Arrivée : "),
      r(`${q ? frDate(request.arrival) : `le ${DATE_BLANK}`} à partir de ${vars.arrivee}    ·    `),
      b("Départ : "),
      r(`${q ? frDate(request.departure) : `le ${DATE_BLANK}`} au plus tard à ${vars.depart}    ·    `),
      b(`${q ? q.nights : "____"} nuit${q?.nights === 1 ? "" : "s"}`),
    ]),
    p([
      b("Occupants : "),
      r(
        q
          ? `${q.adults} adulte(s) de plus de 18 ans,  ${q.children} enfant(s) de 2 à 17 ans,  ${q.babies} enfant(s) de moins de 2 ans  –  total : ${q.adults + q.children + q.babies} pers.`
          : "____ adulte(s) de plus de 18 ans,  ____ enfant(s) de 2 à 17 ans,  ____ enfant(s) de moins de 2 ans  –  total : ____ pers.",
      ),
    ]),
  ];

  // ---------- 3. Tarification ----------
  const C = [4600, 1950, 2268, 1500];
  const head = (t, align) =>
    cell([b(t, { size: 17, color: GREY })], C[["Désignation", "Tarif", "Choix / quantité", "Montant"].indexOf(t)], { fill: CREAM2, align });
  const band = (text, sub) =>
    new TableRow({
      children: [
        cell(
          [b(text, { color: "FFFFFF", size: 18, characterSpacing: 10 }), r(`   ${sub}`, { color: "FFFFFF", size: 16, italics: true })],
          W,
          { span: 4, fill: TERRA },
        ),
      ],
    });
  const line = (label, tarif, qty, amount, o = {}) =>
    new TableRow({
      children: [
        cell(label, C[0], o),
        cell(tarif, C[1], { ...o, align: AlignmentType.CENTER }),
        cell(qty, C[2], { ...o, align: AlignmentType.CENTER }),
        cell([o.bold ? b(amount) : r(amount)], C[3], { ...o, align: AlignmentType.RIGHT }),
      ],
    });
  const arrival = arrivalLines(pricing, q, cs.classement.capacity);
  const tarifs = new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: C,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          head("Désignation"),
          head("Tarif", AlignmentType.CENTER),
          head("Choix / quantité", AlignmentType.CENTER),
          head("Montant", AlignmentType.RIGHT),
        ],
      }),
      band("A.  HÉBERGEMENT", "réglé avant l'arrivée"),
      line(
        [b("Loyer de l'hébergement"), r(` pour ${q ? q.nights : "____"} nuit${q?.nights === 1 ? "" : "s"}`)],
        rentLabel,
        "1 séjour",
        amount(rent),
        { bold: true },
      ),
      line(
        [r("   ↳ "), b(`Acompte de ${vars.acompte} du loyer`, { color: TERRA }), r(" – à la réservation")],
        `${vars.acompte} du loyer`,
        "—",
        amount(deposit),
        {
          fill: CREAM,
          bold: true,
        },
      ),
      line(
        [r("   ↳ "), b("Solde du loyer"), r(` – avant le ${balanceDate || DATE_BLANK}`)],
        "loyer − acompte",
        "—",
        amount(rent === null ? null : Math.round((rent - deposit) * 100) / 100),
        { fill: CREAM, bold: true },
      ),
      band("B.  FORFAITS, OPTIONS ET TAXE", "réglés sur place, à l'arrivée au gîte"),
      ...arrival.lines.map((l) => line(l.label, l.tarif, l.qty, l.amount)),
      line([b("Total à régler à l'arrivée (B)")], "", "", arrival.total, { fill: CREAM, bold: true }),
      new TableRow({
        children: [
          cell([b("COÛT TOTAL DU SÉJOUR  (A + B)", { color: "FFFFFF", characterSpacing: 10 })], C[0] + C[1] + C[2], { span: 3, fill: INK }),
          cell([b(rent === null ? BLANK : `${euro(rent + arrival.sum)}${arrival.variable ? " +" : ""}`, { color: "FFFFFF" })], C[3], {
            fill: INK,
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
    ],
  });
  const tarifNotes = p(
    [
      r(`${fill(cs.texts.rentIncludes)} `, { size: SZS }),
      b(`Dépôt de garantie : ${vars.caution} ${vars.mode_caution}`.trim(), { size: SZS }),
      r(", remis à l'arrivée et restitué selon les conditions générales ; il ne fait pas partie du prix du séjour.", { size: SZS }),
    ],
    { spacing: { before: 60, after: 40, line: 240 }, alignment: AlignmentType.JUSTIFIED },
  );

  const validation = p(
    [
      r("Cette proposition est valable jusqu'au "),
      b(DATE_BLANK),
      r(". Pour réserver, retournez avant cette date un exemplaire signé sur les 2 pages (courrier ou scan par e-mail) et l'acompte de "),
      b(amount(deposit)),
      r(` ${fill(cs.terms.paymentMethods)}. Passé cette date, la proposition est caduque.`),
    ],
    { alignment: AlignmentType.JUSTIFIED },
  );

  // ---------- Conditions générales ----------
  const cg = cs.articles.map((a, n) => art(n + 1, fill(a.title), fill(a.text)));

  const small = (text) => r(text, { size: 14, color: GREY });
  const footer = new Footer({
    children: [
      new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 4 } },
        tabStops: [{ type: TabStopType.RIGHT, position: W }],
        children: [
          small(
            [
              "Manoir de la Champagne",
              cs.owner.siret && `SIRET ${cs.owner.siret}`,
              cs.classement.number && `Meublé de tourisme ${stars} n° ${cs.classement.number}`,
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          small("\tParaphes : ______ / ______     Page "),
          new TextRun({ children: [PageNumber.CURRENT], font: BODY, size: 14, color: GREY }),
          small(" / "),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], font: BODY, size: 14, color: GREY }),
        ],
      }),
    ],
  });

  const doc = new Document({
    creator: "Manoir de la Champagne",
    title: "Contrat de location saisonnière – Manoir de la Champagne",
    styles: { default: { document: { run: { font: BODY, size: SZ, color: INK } } } },
    sections: [
      {
        properties: {
          page: { size: { width: 11906, height: 16838 }, margin: { top: 680, bottom: 680, left: 794, right: 794, footer: 340 } },
        },
        footers: { default: footer },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 0 },
            children: [new TextRun({ text: "Manoir de la Champagne", font: HEAD, size: 40, bold: true, color: TERRA })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 20 },
            children: [
              r(`Gîte rural  ·  Meublé de tourisme classé ${stars}  ·  ${cs.classement.capacity} personnes  ·  Millières (Manche)`, {
                color: GREY,
                size: 18,
                characterSpacing: 10,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 60, after: 100 },
            children: [
              new TextRun({ text: "CONTRAT DE LOCATION SAISONNIÈRE", font: HEAD, size: 26, bold: true, color: INK, characterSpacing: 40 }),
            ],
          }),
          p([r(fill(cs.texts.intro), { italics: true })], { alignment: AlignmentType.JUSTIFIED }),
          section("1", "Les parties"),
          parties,
          section("2", "Le logement, les dates et les occupants"),
          ...logement,
          section("3", "Prix du séjour et modalités de paiement"),
          tarifs,
          tarifNotes,
          section("4", "Validation de la réservation"),
          validation,
          signatures(cs.owner),
          section("5", "Conditions générales de location", true),
          ...cg,
          section("6", "Acceptation"),
          p([
            r(
              "Fait en deux exemplaires. Les parties déclarent avoir pris connaissance des 2 pages du présent contrat et de l'état descriptif du logement, et en accepter toutes les clauses.",
            ),
          ]),
          signatures(cs.owner),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

/** File name of the filled contract, e.g. contrat-martin-2027-07-12.docx */
export function contractFileName(request) {
  const slug = (request?.name ?? "vierge")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `contrat-${slug || "locataire"}${request?.arrival ? `-${request.arrival}` : ""}.docx`;
}
