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
 * Le contrat existe en français, anglais et allemand : le visiteur le reçoit dans la langue du site
 * qu'il a utilisé. Les textes modifiables (introduction, articles…) ont leur traduction dans
 * admin › Contrat ; une traduction laissée vide reprend le texte français.
 */

export const CONTRACT_LANGS = ["fr", "en", "de"];
const TRANSLATED = ["en", "de"];
export const contractLang = (lang) => (CONTRACT_LANGS.includes(lang) ? lang : "fr");

const NBSP = /[\u00a0\u202f]/g;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Fixed wording of the contract, per language. */
const L = {
  fr: {
    locale: "fr-FR",
    hour: (h) => `${h} h`,
    percent: (n) => `${n} %`,
    money: (n) => `${n} €`,
    blankMoney: "………… €",
    date: (iso) => iso.split("-").reverse().join("/"),
    colon: " : ",
    yes: "oui",
    no: "non",
    cleaning: "Forfait ménage de fin de séjour",
    mandatory: "obligatoire",
    tax: "Taxe de séjour",
    taxWho: " (adultes de plus de 18 ans)",
    taxRate: (p) => `${p} / adulte / nuit`,
    taxQty: (a, n) => `${a} ad. × ${n} n.`,
    extra: (c) => `Supplément au-delà de ${c} personnes`,
    extraRate: (p) => `${p} / pers. / nuit`,
    extraQty: (x, n) => `${x} p. × ${n} n.`,
    option: "Option ",
    perPerson: (p) => `${p} / pers.`,
    people: (n) => `${n} p.`,
    sheets: "location de draps",
    towels: "linge de toilette",
    towelsDetail: " (drap de bain, serviette, gant)",
    spa: "spa extérieur (jacuzzi)",
    spaRange: (a, b) => `de ${a} à ${b}`,
    byLength: "selon la durée",
    heating: "forfait chauffage",
    week: " (semaine)",
    weekend: " (week-end)",
    heatingRates: (w, we) => `${w} sem. / ${we} w.-e.`,
    charging: "recharge de véhicule électrique",
    perCharge: (p) => `${p} / recharge`,
    byUse: "selon usage",
    horse: "cheval au pré",
    perHorse: (p) => `${p} / cheval / jour`,
    byNumber: "selon nombre",
    owner: "LE PROPRIÉTAIRE",
    tenant: "LE LOCATAIRE",
    signedAt: (name, city, date) => `${name} – fait à ${city}, le ${date}`,
    signature: "Signature :",
    tenantSigned: "Nom : ……………………… fait à ……………… le __ / __ / 20__",
    tenantSignature: "Signature précédée de la mention manuscrite « Lu et approuvé » :",
    article: "Article",
    name: "Nom",
    fullName: "Nom, prénom",
    address: "Adresse",
    phone: "Téléphone",
    email: "E-mail",
    lodgingLabel: "Logement : ",
    lodging: ({ address, stars, capacity, since }) =>
      `gîte rural « Manoir de la Champagne », ${address}, meublé de tourisme classé ${stars} étoile${stars > 1 ? "s" : ""} (${capacity} personnes)${since ? ` depuis le ${since}` : ""}.`,
    arrival: "Arrivée : ",
    departure: "Départ : ",
    onBlank: (d) => `le ${d}`,
    from: (h) => ` à partir de ${h}`,
    until: (h) => ` au plus tard à ${h}`,
    nights: (n) => (n === null ? "____ nuits" : `${n} nuit${n === 1 ? "" : "s"}`),
    occupantsLabel: "Occupants : ",
    occupants: (a, c, b, t) =>
      `${a} adulte(s) de plus de 18 ans,  ${c} enfant(s) de 2 à 17 ans,  ${b} enfant(s) de moins de 2 ans  –  total : ${t} pers.`,
    heads: ["Désignation", "Tarif", "Choix / quantité", "Montant"],
    bandA: ["A.  HÉBERGEMENT", "réglé avant l'arrivée"],
    rent: "Loyer de l'hébergement",
    forNights: (nights) => ` pour ${nights}`,
    agreed: "tarif convenu",
    byPeriod: "selon la période",
    oneStay: "1 séjour",
    deposit: (pct) => `Acompte de ${pct} du loyer`,
    onBooking: " – à la réservation",
    ofRent: (pct) => `${pct} du loyer`,
    fullRent: "Totalité du loyer",
    lateBooking: (days) => `arrivée dans moins de ${days} jours`,
    balance: "Solde du loyer",
    before: (d) => ` – avant le ${d}`,
    balanceRate: "loyer − acompte",
    bandB: ["B.  FORFAITS, OPTIONS ET TAXE", "réglés sur place, à l'arrivée au gîte"],
    totalB: "Total à régler à l'arrivée (B)",
    total: "COÛT TOTAL DU SÉJOUR  (A + B)",
    securityDeposit: "Dépôt de garantie : ",
    securityDepositEnd: ", remis à l'arrivée et restitué selon les conditions générales ; il ne fait pas partie du prix du séjour.",
    validUntil: "Cette proposition est valable jusqu'au ",
    toBook: ". Pour réserver, retournez avant cette date un exemplaire signé sur les 2 pages (courrier ou scan par e-mail) et ",
    theDeposit: "l'acompte de ",
    theFullRent: "la totalité du loyer, soit ",
    lapses: (pay) => ` ${pay}. Passé cette date, la proposition est caduque.`,
    classified: (stars, n) => `Meublé de tourisme ${stars} n° ${n}`,
    initials: "\tParaphes : ______ / ______     Page ",
    docTitle: "Contrat de location saisonnière – Manoir de la Champagne",
    tagline: (stars, c) => `Gîte rural  ·  Meublé de tourisme classé ${stars}  ·  ${c} personnes  ·  Millières (Manche)`,
    title: "CONTRAT DE LOCATION SAISONNIÈRE",
    sections: [
      "Les parties",
      "Le logement, les dates et les occupants",
      "Prix du séjour et modalités de paiement",
      "Validation de la réservation",
      "Conditions générales de location",
      "Acceptation",
    ],
    acceptance:
      "Fait en deux exemplaires. Les parties déclarent avoir pris connaissance des 2 pages du présent contrat et de l'état descriptif du logement, et en accepter toutes les clauses.",
    file: "contrat",
    blankFile: "contrat-location-manoir-de-la-champagne.docx",
  },
  en: {
    locale: "en-GB",
    hour: (h) => (h === 0 ? "midnight" : h === 12 ? "noon" : `${h % 12} ${h < 12 ? "am" : "pm"}`),
    percent: (n) => `${n}%`,
    money: (n) => `€${n}`,
    blankMoney: "€ …………",
    date: (iso) => iso.split("-").reverse().join("/"),
    colon: ": ",
    yes: "yes",
    no: "no",
    cleaning: "End-of-stay cleaning fee",
    mandatory: "mandatory",
    tax: "Tourist tax",
    taxWho: " (adults over 18)",
    taxRate: (p) => `${p} / adult / night`,
    taxQty: (a, n) => `${a} ad. × ${n} nts`,
    extra: (c) => `Supplement beyond ${c} guests`,
    extraRate: (p) => `${p} / pers. / night`,
    extraQty: (x, n) => `${x} p. × ${n} nts`,
    option: "Option: ",
    perPerson: (p) => `${p} / pers.`,
    people: (n) => `${n} p.`,
    sheets: "bed linen hire",
    towels: "towels",
    towelsDetail: " (bath sheet, towel, washcloth)",
    spa: "outdoor spa (hot tub)",
    spaRange: (a, b) => `from ${a} to ${b}`,
    byLength: "depending on length",
    heating: "heating package",
    week: " (week)",
    weekend: " (weekend)",
    heatingRates: (w, we) => `${w} week / ${we} wknd`,
    charging: "electric vehicle charging",
    perCharge: (p) => `${p} / charge`,
    byUse: "according to use",
    horse: "horse in the paddock",
    perHorse: (p) => `${p} / horse / day`,
    byNumber: "according to number",
    owner: "THE OWNER",
    tenant: "THE TENANT",
    signedAt: (name, city, date) => `${name} – signed at ${city}, on ${date}`,
    signature: "Signature:",
    tenantSigned: "Name: ……………………… signed at ……………… on __ / __ / 20__",
    tenantSignature: "Signature preceded by the handwritten words “Read and approved”:",
    article: "Article",
    name: "Name",
    fullName: "Full name",
    address: "Address",
    phone: "Phone",
    email: "E-mail",
    lodgingLabel: "Property: ",
    lodging: ({ address, stars, capacity, since }) =>
      `gîte “Manoir de la Champagne”, ${address}, furnished tourist accommodation rated ${stars} star${stars > 1 ? "s" : ""} (${capacity} guests)${since ? ` since ${since}` : ""}.`,
    arrival: "Arrival: ",
    departure: "Departure: ",
    onBlank: (d) => `on ${d}`,
    from: (h) => ` from ${h}`,
    until: (h) => ` by ${h} at the latest`,
    nights: (n) => (n === null ? "____ nights" : `${n} night${n === 1 ? "" : "s"}`),
    occupantsLabel: "Guests: ",
    occupants: (a, c, b, t) => `${a} adult(s) over 18,  ${c} child(ren) aged 2 to 17,  ${b} child(ren) under 2  –  total: ${t} guests`,
    heads: ["Item", "Rate", "Choice / quantity", "Amount"],
    bandA: ["A.  ACCOMMODATION", "paid before arrival"],
    rent: "Accommodation rent",
    forNights: (nights) => ` for ${nights}`,
    agreed: "agreed rate",
    byPeriod: "depending on dates",
    oneStay: "1 stay",
    deposit: (pct) => `Deposit of ${pct} of the rent`,
    onBooking: " – on booking",
    ofRent: (pct) => `${pct} of the rent`,
    fullRent: "Full rent",
    lateBooking: (days) => `arrival in less than ${days} days`,
    balance: "Balance of the rent",
    before: (d) => ` – before ${d}`,
    balanceRate: "rent − deposit",
    bandB: ["B.  FEES, OPTIONS AND TAX", "paid on site, on arrival at the gîte"],
    totalB: "Total payable on arrival (B)",
    total: "TOTAL COST OF THE STAY  (A + B)",
    securityDeposit: "Security deposit: ",
    securityDepositEnd: ", handed over on arrival and returned under the general terms; it is not part of the price of the stay.",
    validUntil: "This offer is valid until ",
    toBook: ". To book, return before this date a copy signed on both pages (by post or scanned by e-mail) and ",
    theDeposit: "the deposit of ",
    theFullRent: "the full rent, i.e. ",
    lapses: (pay) => ` ${pay}. After this date, the offer lapses.`,
    classified: (stars, n) => `Furnished tourist accommodation ${stars} no. ${n}`,
    initials: "\tInitials: ______ / ______     Page ",
    docTitle: "Holiday rental contract – Manoir de la Champagne",
    tagline: (stars, c) => `Gîte  ·  Rated furnished tourist accommodation ${stars}  ·  ${c} guests  ·  Millières (Manche, Normandy)`,
    title: "HOLIDAY RENTAL CONTRACT",
    sections: [
      "The parties",
      "The property, the dates and the guests",
      "Price of the stay and payment terms",
      "Confirming the booking",
      "General terms and conditions",
      "Acceptance",
    ],
    acceptance:
      "Made in two copies. The parties declare that they have read the 2 pages of this contract and the description of the property, and accept all of its terms.",
    file: "contract",
    blankFile: "rental-contract-manoir-de-la-champagne.docx",
  },
  de: {
    locale: "de-DE",
    hour: (h) => `${h} Uhr`,
    percent: (n) => `${n} %`,
    money: (n) => `${n} €`,
    blankMoney: "………… €",
    date: (iso) => iso.split("-").reverse().join("."),
    colon: ": ",
    yes: "ja",
    no: "nein",
    cleaning: "Endreinigung",
    mandatory: "obligatorisch",
    tax: "Kurtaxe",
    taxWho: " (Erwachsene über 18 Jahre)",
    taxRate: (p) => `${p} / Erw. / Nacht`,
    taxQty: (a, n) => `${a} Erw. × ${n} N.`,
    extra: (c) => `Zuschlag für mehr als ${c} Personen`,
    extraRate: (p) => `${p} / Pers. / Nacht`,
    extraQty: (x, n) => `${x} P. × ${n} N.`,
    option: "Option: ",
    perPerson: (p) => `${p} / Pers.`,
    people: (n) => `${n} P.`,
    sheets: "Bettwäsche",
    towels: "Handtücher",
    towelsDetail: " (Badetuch, Handtuch, Waschlappen)",
    spa: "Außenwhirlpool (Jacuzzi)",
    spaRange: (a, b) => `von ${a} bis ${b}`,
    byLength: "je nach Dauer",
    heating: "Heizpauschale",
    week: " (Woche)",
    weekend: " (Wochenende)",
    heatingRates: (w, we) => `${w} Woche / ${we} WE`,
    charging: "Laden eines Elektroautos",
    perCharge: (p) => `${p} / Ladung`,
    byUse: "nach Verbrauch",
    horse: "Pferd auf der Weide",
    perHorse: (p) => `${p} / Pferd / Tag`,
    byNumber: "je nach Anzahl",
    owner: "DER VERMIETER",
    tenant: "DER MIETER",
    signedAt: (name, city, date) => `${name} – ${city}, den ${date}`,
    signature: "Unterschrift:",
    tenantSigned: "Name: ……………………… Ort: ……………… Datum: __ / __ / 20__",
    tenantSignature: "Unterschrift mit dem handschriftlichen Vermerk „Gelesen und genehmigt“:",
    article: "Artikel",
    name: "Name",
    fullName: "Name, Vorname",
    address: "Adresse",
    phone: "Telefon",
    email: "E-Mail",
    lodgingLabel: "Unterkunft: ",
    lodging: ({ address, stars, capacity, since }) =>
      `Ferienhaus (gîte rural) „Manoir de la Champagne“, ${address}, klassifizierte Ferienunterkunft mit ${stars} Stern${stars > 1 ? "en" : ""} (${capacity} Personen)${since ? ` seit dem ${since}` : ""}.`,
    arrival: "Anreise: ",
    departure: "Abreise: ",
    onBlank: (d) => `am ${d}`,
    from: (h) => ` ab ${h}`,
    until: (h) => ` spätestens um ${h}`,
    nights: (n) => (n === null ? "____ Nächte" : `${n} ${n === 1 ? "Nacht" : "Nächte"}`),
    occupantsLabel: "Personen: ",
    occupants: (a, c, b, t) =>
      `${a} Erwachsene(r) über 18 Jahre,  ${c} Kind(er) von 2 bis 17 Jahren,  ${b} Kind(er) unter 2 Jahren  –  insgesamt: ${t} Pers.`,
    heads: ["Leistung", "Preis", "Auswahl / Menge", "Betrag"],
    bandA: ["A.  UNTERKUNFT", "vor der Anreise zu zahlen"],
    rent: "Miete der Unterkunft",
    forNights: (nights) => ` für ${nights}`,
    agreed: "vereinbarter Preis",
    byPeriod: "je nach Zeitraum",
    oneStay: "1 Aufenthalt",
    deposit: (pct) => `Anzahlung von ${pct} der Miete`,
    onBooking: " – bei der Reservierung",
    ofRent: (pct) => `${pct} der Miete`,
    fullRent: "Gesamte Miete",
    lateBooking: (days) => `Anreise in weniger als ${days} Tagen`,
    balance: "Restbetrag der Miete",
    before: (d) => ` – vor dem ${d}`,
    balanceRate: "Miete − Anzahlung",
    bandB: ["B.  PAUSCHALEN, OPTIONEN UND KURTAXE", "vor Ort bei der Anreise zu zahlen"],
    totalB: "Bei der Anreise zu zahlen (B)",
    total: "GESAMTKOSTEN DES AUFENTHALTS  (A + B)",
    securityDeposit: "Kaution: ",
    securityDepositEnd:
      ", bei der Anreise zu hinterlegen und gemäß den Allgemeinen Mietbedingungen zurückzugeben; sie ist nicht Teil des Preises des Aufenthalts.",
    validUntil: "Dieses Angebot gilt bis zum ",
    toBook:
      ". Zur Reservierung senden Sie bitte vor diesem Datum ein auf beiden Seiten unterschriebenes Exemplar zurück (per Post oder eingescannt per E-Mail) und leisten ",
    theDeposit: "die Anzahlung von ",
    theFullRent: "die gesamte Miete, d. h. ",
    lapses: (pay) => ` ${pay}. Nach diesem Datum verfällt das Angebot.`,
    classified: (stars, n) => `Ferienunterkunft ${stars} Nr. ${n}`,
    initials: "\tParaphen: ______ / ______     Seite ",
    docTitle: "Mietvertrag für eine Ferienunterkunft – Manoir de la Champagne",
    tagline: (stars, c) => `Ferienhaus  ·  Klassifizierte Ferienunterkunft ${stars}  ·  ${c} Personen  ·  Millières (Manche, Normandie)`,
    title: "MIETVERTRAG FÜR EINE FERIENUNTERKUNFT",
    sections: [
      "Die Parteien",
      "Unterkunft, Daten und Personen",
      "Preis des Aufenthalts und Zahlungsbedingungen",
      "Bestätigung der Reservierung",
      "Allgemeine Mietbedingungen",
      "Annahme",
    ],
    acceptance:
      "In zwei Exemplaren ausgefertigt. Die Parteien erklären, die 2 Seiten dieses Vertrags und die Beschreibung der Unterkunft gelesen zu haben und alle Bestimmungen anzunehmen.",
    file: "mietvertrag",
    blankFile: "mietvertrag-manoir-de-la-champagne.docx",
  },
};

/** Wording of the contract in a language (French when unknown). */
const words = (lang) => L[contractLang(lang)];

/** The owner's title as set in French (admin › Contrat), in the other languages. */
const CIVILITY = {
  en: {
    madame: "Mrs",
    mme: "Mrs",
    mademoiselle: "Miss",
    monsieur: "Mr",
    "m.": "Mr",
    "madame et monsieur": "Mr and Mrs",
    "monsieur et madame": "Mr and Mrs",
  },
  de: {
    madame: "Frau",
    mme: "Frau",
    mademoiselle: "Frau",
    monsieur: "Herr",
    "m.": "Herr",
    "madame et monsieur": "Frau und Herr",
    "monsieur et madame": "Herr und Frau",
  },
};
const civilityIn = (lang, civility) => CIVILITY[lang]?.[civility.trim().toLowerCase()] ?? civility;

/** Amount with cents: "1 234,50 €", "€1,234.50", "1.234,50 €". */
const euroIn = (l, n) => l.money(n.toLocaleString(l.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(NBSP, " "));
/** Whole euros stay whole ("350 €"), otherwise with cents. */
const priceIn = (l, n) => (Number.isInteger(n) ? l.money(n.toLocaleString(l.locale).replace(NBSP, " ")) : euroIn(l, n));
const dateIn = (l, iso) => (ISO.test(iso ?? "") ? l.date(iso) : "");

/**
 * Texts of the contract in one language: the French settings, or their translation; a translated
 * text left empty falls back to the French one.
 */
export function localizedTexts(cs, lang) {
  const fr = {
    intro: cs.texts.intro,
    lodging: cs.texts.lodging,
    rentIncludes: cs.texts.rentIncludes,
    paymentMethods: cs.terms.paymentMethods,
    securityDepositMethod: cs.terms.securityDepositMethod,
    articles: cs.articles,
  };
  const tr = contractLang(lang) === "fr" ? null : cs.translations?.[lang];
  if (!tr) return fr;
  const pick = (k) => tr[k] || fr[k];
  return {
    intro: pick("intro"),
    lodging: pick("lodging"),
    rentIncludes: pick("rentIncludes"),
    paymentMethods: pick("paymentMethods"),
    securityDepositMethod: pick("securityDepositMethod"),
    articles: fr.articles.map((a, i) => ({ title: tr.articles?.[i]?.title || a.title, text: tr.articles?.[i]?.text || a.text })),
  };
}

/** Values that the texts of the contract can use as {{variable}}, written in the contract's language. */
export function contractVars(settings, pricing, lang = "fr") {
  const l = words(lang);
  const t = settings.terms;
  const cleaning = pricing.extras.find((x) => x.id === "menage")?.price ?? 0;
  return {
    acompte: l.percent(t.depositPercent),
    solde_jours: String(t.balanceDays),
    caution: priceIn(l, t.securityDeposit),
    mode_caution: localizedTexts(settings, lang).securityDepositMethod,
    arrivee: l.hour(t.checkIn),
    depart: l.hour(t.checkOut),
    annulation_jours: String(t.cancellationDays),
    relance_jours: String(t.reminderDays),
    restitution_jours: String(t.depositReturnDays),
    menage: priceIn(l, cleaning),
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

/** Translated texts and their maximum length (the French ones live in `texts` and `terms`). */
const TR_FIELDS = { intro: 1500, lodging: 500, rentIncludes: 800, paymentMethods: 400, securityDepositMethod: 80 };
const frText = (value, key) => (key in value.texts ? value.texts[key] : value.terms[key]);

/**
 * Translation of the editable texts into one language, article by article in the order of the French
 * ones. A text left empty falls back to the French one. Settings saved before translations existed
 * get the default translation of every text still identical to the default French one.
 */
function normalizeTranslation(input, lang, value, defaults) {
  const def = defaults.translations?.[lang] ?? {};
  if (input && typeof input === "object") {
    const articles = Array.isArray(input.articles) ? input.articles : [];
    return {
      ...Object.fromEntries(Object.entries(TR_FIELDS).map(([k, max]) => [k, cleanText(input[k], max) ?? ""])),
      articles: value.articles.map((_, i) => ({
        title: cleanText(articles[i]?.title, 120) ?? "",
        text: cleanText(articles[i]?.text, 3000) ?? "",
      })),
    };
  }
  const same = (a, b) => (a ?? "").trim() === (b ?? "").trim();
  return {
    ...Object.fromEntries(Object.keys(TR_FIELDS).map((k) => [k, same(frText(value, k), frText(defaults, k)) ? (def[k] ?? "") : ""])),
    articles: value.articles.map((a) => {
      const titleAt = defaults.articles.findIndex((d) => same(d.title, a.title));
      const textAt = defaults.articles.findIndex((d) => same(d.text, a.text));
      return { title: def.articles?.[titleAt]?.title ?? "", text: def.articles?.[textAt]?.text ?? "" };
    }),
  };
}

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
  const value = {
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
  value.translations = Object.fromEntries(TRANSLATED.map((l) => [l, normalizeTranslation(i.translations?.[l], l, value, defaults)]));
  return value;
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

const DATE_BLANK = "____ / ____ / 20____";
const longDate = (l, iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  const weekday = d.toLocaleDateString(l.locale, { weekday: "long", timeZone: "UTC" });
  return `${weekday}${l.locale === "de-DE" ? "," : ""} ${l.date(iso)}`;
};
/** Day (ISO) of a moment, as seen by the owners. */
const parisDay = (date) => new Date(date).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const nightsBetween = (a, d) => Math.round((Date.parse(d) - Date.parse(a)) / 86400000);

function section(num, title, pageBreakBefore = false) {
  return new Paragraph({
    keepNext: true,
    pageBreakBefore,
    spacing: { before: 70, after: 40 },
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
    margins: { top: 12, bottom: 12, left: 80, right: 80 },
    verticalAlign: VerticalAlign.CENTER,
    borders: thinBorders,
    shading: o.fill ? { type: ShadingType.CLEAR, color: "auto", fill: o.fill } : undefined,
    columnSpan: o.span,
    children: [new Paragraph({ alignment: o.align, spacing: { after: 0 }, children: typeof runs === "string" ? [r(runs)] : runs })],
  });
}

/** Rows of part B, computed from the live pricing and the request (or left blank). */
function arrivalLines(l, lang, pricing, q, capacity) {
  const extra = (id) => pricing.extras.find((x) => x.id === id);
  const label = (x) => x?.label?.[lang] || x?.label?.fr || "";
  const price = (n) => priceIn(l, n);
  const euro = (n) => euroIn(l, n);
  const BLANK = l.blankMoney;
  const nights = q?.nights ?? null;
  const people = q ? q.adults + q.children : null; // les bébés ne paient ni linge ni supplément
  const chosen = (id) => q?.options.includes(id);
  const yesNo = `☐ ${l.yes}  ☐ ${l.no}`;
  const lines = [];
  let total = 0;
  let variable = false;
  const add = (label, tarif, qty, amount) => {
    if (typeof amount === "number") total += amount;
    lines.push({ label, tarif, qty, amount: typeof amount === "number" ? euro(amount) : amount });
  };
  const box = (id) => (q ? (chosen(id) ? `☒ ${l.yes}` : `☐ ${l.no}`) : yesNo);

  const menage = extra("menage")?.price ?? 0;
  add([b(l.cleaning), r(` (${l.mandatory})`)], price(menage), l.mandatory, menage);

  const taxe = extra("taxe")?.price ?? 0;
  add(
    [b(l.tax), r(l.taxWho)],
    l.taxRate(price(taxe)),
    q ? l.taxQty(q.adults, nights) : l.taxQty("___", "___"),
    q ? Math.round(taxe * q.adults * nights * 100) / 100 : BLANK,
  );

  const sup = extra("personne-sup")?.price ?? 15;
  const beyond = q ? Math.max(0, people - capacity) : null;
  add(
    [b(l.extra(capacity))],
    l.extraRate(price(sup)),
    q ? (beyond ? l.extraQty(beyond, nights) : "—") : l.extraQty("___", "___"),
    q ? (beyond ? beyond * sup * nights : "—") : BLANK,
  );

  const perPerson = (id, name, detail) => {
    const x = extra(id);
    if (!x) return;
    add(
      [r(l.option), b(name), r(detail ?? "")],
      l.perPerson(price(x.price)),
      q ? (chosen(id) ? `☒ ${l.yes}   ${l.people(people)}` : `☐ ${l.no}`) : `${yesNo}   ${l.people("___")}`,
      q ? (chosen(id) ? x.price * people : "—") : BLANK,
    );
  };
  perPerson("draps", l.sheets);
  perPerson("serviettes", l.towels, l.towelsDetail);

  const spaPrices = ["spa", "spa-3-nuits", "spa-semaine", "spa-2-semaines"]
    .map((id) => extra(id)?.price)
    .filter((n) => typeof n === "number");
  const spaRange = () => (spaPrices.length ? l.spaRange(price(Math.min(...spaPrices)), price(Math.max(...spaPrices))) : l.byLength);
  // Spa and heating: the variant follows the length of the stay.
  const spaId = nights === null ? null : nights <= 2 ? "spa" : nights <= 4 ? "spa-3-nuits" : nights <= 7 ? "spa-semaine" : "spa-2-semaines";
  const spa = spaId && extra(spaId);
  add(
    [r(l.option), b(l.spa), r(spa ? ` – ${label(spa).replace(/^[^·]*·\s*/, "")}` : "")],
    spa ? price(spa.price) : spaRange(),
    box("spa"),
    q ? (chosen("spa") && spa ? spa.price : "—") : BLANK,
  );
  const heatId = nights === null ? null : nights >= 5 ? "chauffage-semaine" : "chauffage-weekend";
  const heat = heatId && extra(heatId);
  add(
    [r(l.option), b(l.heating), r(heat ? (heatId === "chauffage-semaine" ? l.week : l.weekend) : "")],
    heat
      ? price(heat.price)
      : l.heatingRates(price(extra("chauffage-semaine")?.price ?? 85), price(extra("chauffage-weekend")?.price ?? 40)),
    box("chauffage"),
    q ? (chosen("chauffage") && heat ? heat.price : "—") : BLANK,
  );

  const borne = extra("borne");
  if (borne) {
    if (q && chosen("borne")) variable = true;
    add(
      [r(l.option), b(l.charging)],
      l.perCharge(price(borne.price)),
      q ? box("borne") : `${yesNo}   ___ ×`,
      q ? (chosen("borne") ? l.byUse : "—") : BLANK,
    );
  }
  const cheval = extra("cheval");
  if (cheval) {
    if (q && chosen("cheval")) variable = true;
    add(
      [r(l.option), b(l.horse)],
      l.perHorse(price(cheval.price)),
      q ? box("cheval") : `${yesNo}   ___ ×`,
      q ? (chosen("cheval") ? l.byNumber : "—") : BLANK,
    );
  }

  return { lines, sum: total, variable, total: q ? `${euro(total)}${variable ? " +" : ""}` : BLANK };
}

function signatures(l, owner) {
  const half = W / 2;
  const col = (who, children) =>
    new TableCell({
      width: { size: half, type: WidthType.DXA },
      margins: { top: 40, bottom: 40, left: 120, right: 120 },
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
        cantSplit: true, // a signature box must never run over two pages
        children: [
          col(l.owner, [
            p([r(l.signedAt(owner.name, owner.signCity, DATE_BLANK))]),
            p([r(l.signature, { size: SZS, italics: true, color: GREY })]),
            new Paragraph({ spacing: { after: 160 }, children: [] }),
          ]),
          col(l.tenant, [
            p([r(l.tenantSigned)]),
            p([r(l.tenantSignature, { size: SZS, italics: true, color: GREY })]),
            new Paragraph({ spacing: { after: 160 }, children: [] }),
          ]),
        ],
      }),
    ],
  });
}

function art(l, n, title, text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 55, line: 245 },
    children: [b(`${l.article} ${n} – ${title}. `, { color: TERRA }), r(text)],
  });
}

/**
 * @param {object} pricing  current pricing setting ({ extras: [...] })
 * @param {object|null} request  booking request of the site, or null for the blank contract
 * @param {string} lang  language of the contract: fr, en or de
 * @returns {Promise<Buffer>} the .docx file
 */
export async function buildContract({ pricing, settings: cs, site, request = null, lang = "fr" }) {
  lang = contractLang(lang);
  const l = words(lang);
  const texts = localizedTexts(cs, lang);
  const vars = contractVars(cs, pricing, lang);
  const fill = (t) => fillVars(t, vars);
  const euro = (n) => euroIn(l, n);
  const BLANK = l.blankMoney;
  const stars = "★".repeat(cs.classement.stars);
  const classementDate = dateIn(l, cs.classement.date);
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
  const quote = q ? quoteStay(pricing, request.arrival, request.departure, lang) : null;
  const rent = q ? (typeof request.rent === "number" ? request.rent : (quote?.total ?? null)) : null;
  const rentLabel = typeof request?.rent === "number" ? l.agreed : (quote?.label ?? l.byPeriod);
  // Booked less than `balanceDays` before the arrival: the whole rent is due at once (article "Paiement").
  // Counted from the day of the request, so that downloading the contract again never changes its terms.
  const late = q !== null && nightsBetween(parisDay(request.createdAt ?? Date.now()), request.arrival) < cs.terms.balanceDays;
  const deposit = rent === null ? null : late ? rent : Math.round(rent * cs.terms.depositPercent) / 100;
  // The introduction asks for the deposit to be sent with the contract: here, all of the rent.
  const intro = fillVars(texts.intro, late ? { ...vars, acompte: l.percent(100) } : vars);
  const balanceDate = q
    ? dateIn(l, new Date(Date.parse(`${request.arrival}T12:00:00Z`) - cs.terms.balanceDays * 86400000).toISOString().slice(0, 10))
    : "";
  const amount = (n) => (n === null ? BLANK : euro(n));
  const dots = "…………………………………………………………";
  const v = (value, blank = dots) => (value ? r(value) : r(blank));
  const nights = l.nights(q ? q.nights : null);

  // ---------- 1. Parties ----------
  const half = W / 2;
  const partyCol = (title, fill, lines) =>
    new TableCell({
      width: { size: half, type: WidthType.DXA },
      margins: { top: 40, bottom: 40, left: 120, right: 120 },
      borders: thinBorders,
      shading: fill ? { type: ShadingType.CLEAR, color: "auto", fill } : undefined,
      children: [
        new Paragraph({ spacing: { after: 40 }, children: [r(title, { bold: true, color: TERRA, size: 18, characterSpacing: 20 })] }),
        ...lines.map(([k, value]) => new Paragraph({ spacing: { after: 30 }, children: [b(k ? `${k}${l.colon}` : ""), value] })),
      ],
    });
  const typedAddress = (request?.address ?? "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  // A long address runs on, so that the contract keeps to its 2 pages.
  const addressLines = typedAddress.length > 2 ? [typedAddress.join(", ")] : typedAddress;
  const tenantAddress = addressLines.length
    ? addressLines.map((line, i) => [i ? "" : l.address, r(line)])
    : [
        [l.address, r(dots + "……")],
        ["", r(dots + "………………")],
      ];
  const parties = new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [half, half],
    rows: [
      new TableRow({
        children: [
          partyCol(l.owner, CREAM, [
            [l.name, r(`${civilityIn(lang, cs.owner.civility)} ${cs.owner.name}`.trim())],
            [l.address, r(site.address)],
            [l.phone, r(site.phone)],
            [l.email, r(cs.owner.email)],
            ...(cs.owner.siret ? [["SIRET", r(cs.owner.siret)]] : []),
          ]),
          partyCol(l.tenant, null, [
            [l.fullName, v(request?.name)],
            ...tenantAddress,
            [l.phone, v(request?.phone)],
            [l.email, v(request?.email)],
          ]),
        ],
      }),
    ],
  });

  // ---------- 2. Logement ----------
  const blankOcc = "____";
  const logement = [
    p(
      [
        b(l.lodgingLabel),
        r(
          `${l.lodging({ address: site.address, stars: cs.classement.stars, capacity: cs.classement.capacity, since: classementDate })} ${fill(texts.lodging)}`.trim(),
        ),
      ],
      { alignment: AlignmentType.JUSTIFIED },
    ),
    p([
      b(l.arrival),
      r(`${q ? longDate(l, request.arrival) : l.onBlank(DATE_BLANK)}${l.from(vars.arrivee)}    ·    `),
      b(l.departure),
      r(`${q ? longDate(l, request.departure) : l.onBlank(DATE_BLANK)}${l.until(vars.depart)}    ·    `),
      b(nights),
    ]),
    p([
      b(l.occupantsLabel),
      r(
        q
          ? l.occupants(q.adults, q.children, q.babies, q.adults + q.children + q.babies)
          : l.occupants(blankOcc, blankOcc, blankOcc, blankOcc),
      ),
    ]),
  ];

  // ---------- 3. Tarification ----------
  const C = [4750, 2300, 1768, 1500];
  const head = (i, align) => cell([b(l.heads[i], { size: 17, color: GREY })], C[i], { fill: CREAM2, align });
  const band = ([text, sub]) =>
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
  const arrival = arrivalLines(l, lang, pricing, q, cs.classement.capacity);
  const tarifs = new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: C,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [head(0), head(1, AlignmentType.CENTER), head(2, AlignmentType.CENTER), head(3, AlignmentType.RIGHT)],
      }),
      band(l.bandA),
      line([b(l.rent), r(l.forNights(nights))], [r(rentLabel, { size: SZS })], l.oneStay, amount(rent), { bold: true }),
      ...(late
        ? [
            line([r("   ↳ "), b(l.fullRent, { color: TERRA }), r(l.onBooking)], l.lateBooking(cs.terms.balanceDays), "—", amount(rent), {
              fill: CREAM,
              bold: true,
            }),
          ]
        : [
            line([r("   ↳ "), b(l.deposit(vars.acompte), { color: TERRA }), r(l.onBooking)], l.ofRent(vars.acompte), "—", amount(deposit), {
              fill: CREAM,
              bold: true,
            }),
            line(
              [r("   ↳ "), b(l.balance), r(l.before(balanceDate || DATE_BLANK))],
              l.balanceRate,
              "—",
              amount(rent === null ? null : Math.round((rent - deposit) * 100) / 100),
              { fill: CREAM, bold: true },
            ),
          ]),
      band(l.bandB),
      ...arrival.lines.map((x) => line(x.label, x.tarif, x.qty, x.amount)),
      line([b(l.totalB)], "", "", arrival.total, { fill: CREAM, bold: true }),
      new TableRow({
        children: [
          cell([b(l.total, { color: "FFFFFF", characterSpacing: 10 })], C[0] + C[1] + C[2], { span: 3, fill: INK }),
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
      r(`${fill(texts.rentIncludes)} `, { size: SZS }),
      b(`${l.securityDeposit}${vars.caution} ${vars.mode_caution}`.trim(), { size: SZS }),
      r(l.securityDepositEnd, { size: SZS }),
    ],
    { spacing: { before: 60, after: 40, line: 240 }, alignment: AlignmentType.JUSTIFIED },
  );

  const validation = p(
    [
      r(l.validUntil),
      b(DATE_BLANK),
      r(l.toBook + (late ? l.theFullRent : l.theDeposit)),
      b(amount(deposit)),
      r(l.lapses(fill(texts.paymentMethods))),
    ],
    {
      alignment: AlignmentType.JUSTIFIED,
    },
  );

  // ---------- Conditions générales ----------
  const cg = texts.articles.map((a, n) => art(l, n + 1, fill(a.title), fill(a.text)));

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
              cs.classement.number && l.classified(stars, cs.classement.number),
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          small(l.initials),
          new TextRun({ children: [PageNumber.CURRENT], font: BODY, size: 14, color: GREY }),
          small(" / "),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], font: BODY, size: 14, color: GREY }),
        ],
      }),
    ],
  });

  const [s1, s2, s3, s4, s5, s6] = l.sections;
  const doc = new Document({
    creator: "Manoir de la Champagne",
    title: l.docTitle,
    styles: { default: { document: { run: { font: BODY, size: SZ, color: INK } } } },
    sections: [
      {
        properties: {
          page: { size: { width: 11906, height: 16838 }, margin: { top: 567, bottom: 624, left: 794, right: 794, footer: 300 } },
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
            children: [r(l.tagline(stars, cs.classement.capacity), { color: GREY, size: 18, characterSpacing: 10 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 60 },
            children: [new TextRun({ text: l.title, font: HEAD, size: 26, bold: true, color: INK, characterSpacing: 40 })],
          }),
          p([r(intro, { italics: true })], { alignment: AlignmentType.JUSTIFIED }),
          section("1", s1),
          parties,
          section("2", s2),
          ...logement,
          section("3", s3),
          tarifs,
          tarifNotes,
          section("4", s4),
          validation,
          signatures(l, cs.owner),
          section("5", s5, true),
          ...cg,
          section("6", s6),
          p([r(l.acceptance)]),
          signatures(l, cs.owner),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

/** File name of the filled contract, e.g. contrat-martin-2027-07-12.docx, contract-smith-2027-07-12.docx */
export function contractFileName(request, lang = "fr") {
  const slug = (request?.name ?? "vierge")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${words(lang).file}-${slug || "locataire"}${request?.arrival ? `-${request.arrival}` : ""}.docx`;
}

/** File name of the blank contract offered on the site. */
export const blankContractFileName = (lang) => words(lang).blankFile;
