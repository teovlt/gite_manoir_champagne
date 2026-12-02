import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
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

/**
 * Contrat de location saisonnière (Word), rempli avec une demande de réservation du site.
 * Sans demande, on obtient le contrat vierge. Le loyer reste à compléter par les propriétaires :
 * il dépend de la saison, que le site ne sait pas déduire des dates.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const signature = fs.readFileSync(path.join(here, "assets/signature.png"));

export const OWNER = {
  name: "Maryline COURTEILLE",
  address: "2, rue la Champagne – 50190 MILLIÈRES",
  phone: "+33 (0)6 65 15 62 71",
  email: "maryline.courteille@gmail.com",
  siret: "500 707 336 00011",
  classement: "05001050-32822-0196",
  classementDate: "26/04/2022",
};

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
function arrivalLines(pricing, q) {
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
  const beyond = q ? Math.max(0, people - 12) : null;
  add(
    [b("Supplément au-delà de 12 personnes")],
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

  // Spa and heating: the variant follows the length of the stay.
  const spaId = nights === null ? null : nights <= 2 ? "spa" : nights <= 4 ? "spa-3-nuits" : nights <= 7 ? "spa-semaine" : "spa-2-semaines";
  const spa = spaId && extra(spaId);
  add(
    [r("Option "), b("spa extérieur (jacuzzi)"), r(spa ? ` – ${fr(spa).replace(/^Spa\s*·\s*/i, "")}` : "")],
    spa ? price(spa.price) : "selon la durée",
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

  return { lines, total: q ? `${euro(total)}${variable ? " +" : ""}` : BLANK };
}

function signatures() {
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
            p([r(`${OWNER.name} – fait à Millières, le ${DATE_BLANK}`)]),
            new Paragraph({
              spacing: { after: 0 },
              children: [new ImageRun({ type: "png", data: signature, transformation: { width: 118, height: 33 } })],
            }),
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
export async function buildContract(pricing, request = null) {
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
  const menage = pricing.extras.find((x) => x.id === "menage")?.price ?? 0;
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
            ["Nom", r(`Madame ${OWNER.name}`)],
            ["Adresse", r(OWNER.address)],
            ["Téléphone", r(OWNER.phone)],
            ["E-mail", r(OWNER.email)],
            ["SIRET", r(OWNER.siret)],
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
          `gîte rural « Manoir de la Champagne », 2, rue la Champagne, 50190 Millières, meublé de tourisme classé 3 étoiles (12 personnes) depuis le ${OWNER.classementDate}. Animaux non admis. Chèques-Vacances ANCV acceptés.`,
        ),
      ],
      { alignment: AlignmentType.JUSTIFIED },
    ),
    p([
      b("Arrivée : "),
      r(`${q ? frDate(request.arrival) : `le ${DATE_BLANK}`} à partir de 16 h    ·    `),
      b("Départ : "),
      r(`${q ? frDate(request.departure) : `le ${DATE_BLANK}`} au plus tard à 10 h    ·    `),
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
  const arrival = arrivalLines(pricing, q);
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
        "selon la période",
        "1 séjour",
        BLANK,
        { bold: true },
      ),
      line([r("   ↳ "), b("Acompte de 30 % du loyer", { color: TERRA }), r(" – à la réservation")], "30 % du loyer", "—", BLANK, {
        fill: CREAM,
        bold: true,
      }),
      line([r("   ↳ "), b("Solde du loyer"), r(` – avant le ${DATE_BLANK}`)], "loyer − acompte", "—", BLANK, { fill: CREAM, bold: true }),
      band("B.  FORFAITS, OPTIONS ET TAXE", "réglés sur place, à l'arrivée au gîte"),
      ...arrival.lines.map((l) => line(l.label, l.tarif, l.qty, l.amount)),
      line([b("Total à régler à l'arrivée (B)")], "", "", arrival.total, { fill: CREAM, bold: true }),
      new TableRow({
        children: [
          cell([b("COÛT TOTAL DU SÉJOUR  (A + B)", { color: "FFFFFF", characterSpacing: 10 })], C[0] + C[1] + C[2], { span: 3, fill: INK }),
          cell([b(BLANK, { color: "FFFFFF" })], C[3], { fill: INK, align: AlignmentType.RIGHT }),
        ],
      }),
    ],
  });
  const tarifNotes = p(
    [
      r(
        "Le loyer comprend la mise à disposition du gîte et du jardin, l'eau et l'électricité pour un usage domestique normal ; il ne comprend ni la recharge d'un véhicule électrique ni le lavage des véhicules. ",
        { size: SZS },
      ),
      b("Dépôt de garantie : 350 € en espèces", { size: SZS }),
      r(", remis à l'arrivée et restitué selon l'article 6 ; il ne fait pas partie du prix du séjour.", { size: SZS }),
    ],
    { spacing: { before: 60, after: 40, line: 240 }, alignment: AlignmentType.JUSTIFIED },
  );

  const validation = p(
    [
      r("Cette proposition est valable jusqu'au "),
      b(DATE_BLANK),
      r(". Pour réserver, retournez avant cette date un exemplaire signé sur les 2 pages (courrier ou scan par e-mail) et l'acompte de "),
      b(BLANK),
      r(
        " par virement, chèque bancaire à l'ordre de Maryline COURTEILLE, carte bancaire ou Chèques-Vacances. Passé cette date, la proposition est caduque.",
      ),
    ],
    { alignment: AlignmentType.JUSTIFIED },
  );

  // ---------- Conditions générales ----------
  const cg = [
    art(
      1,
      "Réservation",
      "La réservation devient ferme dès que le propriétaire a reçu, avant la date limite indiquée, un exemplaire signé du contrat et l'acompte de 30 % du loyer de l'hébergement. Le locataire conserve le second exemplaire. Le contrat est personnel : le locataire ne peut ni le céder ni sous-louer le gîte, même en partie, sans l'accord écrit du propriétaire, sous peine de résiliation immédiate à ses torts, le prix du séjour restant acquis au propriétaire.",
    ),
    art(
      2,
      "Paiement",
      "L'acompte (30 % du loyer) est versé à la réservation ; le solde du loyer est réglé au plus tard 1 mois avant l'arrivée. Le forfait ménage, la taxe de séjour, le supplément éventuel au-delà de 12 personnes et les options choisies sont réglés sur place, à l'arrivée. Pour une réservation faite moins d'un mois avant l'arrivée, la totalité du loyer est réglée à la réservation. Si le solde n'est pas réglé à l'échéance, le propriétaire peut, après relance restée sans effet pendant 8 jours, considérer la réservation comme annulée par le locataire (article 3).",
    ),
    art(
      3,
      "Annulation par le locataire",
      "Toute annulation est notifiée au propriétaire par lettre recommandée ou par e-mail avec accusé de réception. Annulation plus de 30 jours avant l'arrivée : l'acompte reste acquis au propriétaire. Annulation 30 jours ou moins avant l'arrivée : la totalité du loyer de l'hébergement reste due. Si le locataire ne se présente pas dans les 24 h suivant la date d'arrivée sans avoir prévenu, le contrat est résilié, les sommes versées restent acquises et le propriétaire peut relouer le gîte. Un séjour écourté ne donne lieu à aucun remboursement. En cas d'interdiction officielle de se déplacer ou de recevoir du public (confinement, fermeture administrative) couvrant les dates du séjour, les sommes versées sont remboursées. Le locataire est invité à souscrire une assurance annulation.",
    ),
    art(
      4,
      "Annulation par le propriétaire",
      "Si le propriétaire annule la location, il rembourse immédiatement au locataire l'intégralité des sommes versées.",
    ),
    art(
      5,
      "Arrivée et départ",
      "L'arrivée a lieu à partir de 16 h et le départ au plus tard à 10 h, sauf accord préalable. Le locataire prévient le propriétaire en cas d'arrivée tardive. La location est conclue pour une durée déterminée : le locataire ne peut se prévaloir d'aucun droit au maintien dans les lieux à l'issue du séjour.",
    ),
    art(
      6,
      "Dépôt de garantie",
      "Un dépôt de garantie de 350 € en espèces est remis à l'arrivée. Il ne constitue pas un paiement du loyer ou des options. Il est restitué après l'état des lieux de sortie, déduction faite, sur justificatifs, des frais de remise en état, de ménage supplémentaire, ou de remplacement des objets cassés ou manquants. En cas de départ en dehors des heures prévues empêchant l'état des lieux, il est renvoyé dans un délai maximal de 15 jours. Si les dommages dépassent ce montant, le locataire s'engage à régler la différence.",
    ),
    art(
      7,
      "État des lieux, inventaire et ménage",
      `Un état des lieux et un inventaire sont établis contradictoirement à l'arrivée et au départ. Le locataire entretient le gîte pendant le séjour et le rend rangé, vaisselle propre et rangée, poubelles vidées. Le forfait ménage de ${price(menage)} couvre le nettoyage de fin de séjour ; il ne couvre pas une remise en état due à un usage anormal.`,
    ),
    art(
      8,
      "Occupation et usage des lieux",
      "Le locataire s'engage à : ne pas dépasser le nombre d'occupants indiqué au contrat sans l'accord du propriétaire ; user paisiblement des lieux et respecter le voisinage ; ne pas introduire d'animaux (à défaut, l'accès peut être refusé et la rupture du contrat est alors imputable au locataire) ; libérer les lieux à la date et à l'heure prévues.",
    ),
    art(
      9,
      "Spa et équipements",
      "Le spa extérieur (jacuzzi) et les équipements extérieurs sont utilisés sous la responsabilité du locataire, dans le respect des consignes affichées ; les enfants doivent toujours y être accompagnés et surveillés par un adulte.",
    ),
    art(
      10,
      "Assurance",
      "Le locataire est responsable des dommages causés par lui-même ou par les personnes qui l'accompagnent. Il doit être couvert par une assurance responsabilité civile « villégiature » (souvent incluse dans l'assurance habitation) et pouvoir le justifier sur demande.",
    ),
    art(
      11,
      "Taxe de séjour",
      "La taxe de séjour, fixée par la Communauté de communes, est due par chaque personne de plus de 18 ans et par nuit. Elle est réglée au propriétaire, qui la reverse à la collectivité.",
    ),
    art(
      12,
      "Données personnelles",
      "Les informations du locataire servent uniquement à la gestion de la réservation et aux obligations légales du propriétaire ; elles ne sont jamais transmises à des tiers à des fins commerciales. Le locataire peut y accéder ou les faire rectifier sur simple demande.",
    ),
    art(
      13,
      "Litiges",
      "En cas de désaccord, les parties recherchent d'abord une solution amiable, au besoin avec l'aide des services de Label Manche. À défaut d'accord, le tribunal compétent peut être saisi.",
    ),
  ];

  const small = (text) => r(text, { size: 14, color: GREY });
  const footer = new Footer({
    children: [
      new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 4 } },
        tabStops: [{ type: TabStopType.RIGHT, position: W }],
        children: [
          small(`Manoir de la Champagne · SIRET ${OWNER.siret} · Meublé de tourisme ★★★ n° ${OWNER.classement}`),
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
              r("Gîte rural  ·  Meublé de tourisme classé ★★★  ·  12 personnes  ·  Millières (Manche)", {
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
          p(
            [
              r(
                "Madame, Monsieur, j'ai le plaisir de vous adresser ce contrat de location saisonnière de 2 pages et l'état descriptif du logement. Si cette proposition vous convient, merci de me retourner un exemplaire daté et signé sur les 2 pages, précédé de la mention manuscrite « Lu et approuvé », accompagné de l'acompte de 30 % du montant de l'hébergement.",
                { italics: true },
              ),
            ],
            { alignment: AlignmentType.JUSTIFIED },
          ),
          section("1", "Les parties"),
          parties,
          section("2", "Le logement, les dates et les occupants"),
          ...logement,
          section("3", "Prix du séjour et modalités de paiement"),
          tarifs,
          tarifNotes,
          section("4", "Validation de la réservation"),
          validation,
          signatures(),
          section("5", "Conditions générales de location", true),
          ...cg,
          section("6", "Acceptation"),
          p([
            r(
              "Fait en deux exemplaires. Les parties déclarent avoir pris connaissance des 2 pages du présent contrat et de l'état descriptif du logement, et en accepter toutes les clauses.",
            ),
          ]),
          signatures(),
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
