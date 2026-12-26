import { describe, expect, it, vi } from "vitest";
import {
  CONTRACT_LANGS,
  CONTRACT_VARIABLES,
  blankContractFileName,
  buildContract,
  contractFileName,
  contractLang,
  contractVars,
  fillVars,
  localizedTexts,
  normalizeContract,
  publicContract,
} from "../src/contract.js";
import { contractDefaults, docxText, pricing, site } from "./helpers.js";

const stay = {
  name: "Zoé Martin",
  email: "zoe@exemple.test",
  phone: "06 00 00 00 00",
  address: "2 rue A\n\n 50000 Ville ",
  arrival: "2027-07-10",
  departure: "2027-07-20",
  createdAt: new Date("2027-03-01T10:00:00Z"),
  adults: 2,
  children: 1,
  babies: 1,
  options: ["draps", "spa"],
};
const text = async (request, { lang, settings = contractDefaults(), prices = pricing() } = {}) =>
  docxText(await buildContract({ pricing: prices, settings, site, request, lang }));

describe("filled contract", () => {
  // Rent: a week (1400) + 3/7 of a week (600). On site: 95 + 2 × 10 × 1.10 + 3 × 10 (linen) + 350 (spa).
  it.each([
    ["fr", ["2 000,00 €", "600,00 €", "1 400,00 €", "497,00 €", "2 497,00 €"], "avant le 10/06/2027", "samedi 10/07/2027 à partir de 16 h"],
    ["en", ["€2,000.00", "€600.00", "€1,400.00", "€497.00", "€2,497.00"], "before 10/06/2027", "Saturday 10/07/2027 from 4 pm"],
    ["de", ["2.000,00 €", "600,00 €", "1.400,00 €", "497,00 €", "2.497,00 €"], "vor dem 10.06.2027", "Samstag, 10.07.2027 ab 16 Uhr"],
  ])("has the rent, deposit, balance, extras and total right (%s)", async (lang, amounts, balance, arrival) => {
    const lines = (await text(stay, { lang })).split("\n");
    const at = amounts.map((a) => lines.indexOf(a));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(lines.join("\n")).toContain(balance);
    expect(lines.join("\n")).toContain(arrival);
  });

  it.each(CONTRACT_LANGS)("has no gap, for the guest nor in a blank one (%s)", async (lang) => {
    for (const request of [stay, null]) {
      const content = await text(request, { lang });
      expect(content).not.toMatch(/undefined|null|NaN|\[object|\{\{/);
      expect(content).toContain(site.address);
      expect(content).toContain("SIRET 500 707 336 00011");
    }
  });

  it("names the guest, with the address on its lines", async () => {
    const content = await text(stay);
    expect(content).toContain("Nom, prénom : Zoé Martin\nAdresse : 2 rue A\n50000 Ville\nTéléphone : 06 00 00 00 00");
    expect(content).toContain(
      "2 adulte(s) de plus de 18 ans,  1 enfant(s) de 2 à 17 ans,  1 enfant(s) de moins de 2 ans  –  total : 4 pers.",
    );
  });

  it.each([
    [
      "fr",
      "Totalité du loyer – à la réservation\narrivée dans moins de 30 jours\n—\n2 000,00 €",
      "et la totalité du loyer, soit 2 000,00 €",
      /acompte de 100 %/,
    ],
    ["en", "Full rent – on booking\narrival in less than 30 days\n—\n€2,000.00", "and the full rent, i.e. €2,000.00", /deposit of 100%/],
    [
      "de",
      "Gesamte Miete – bei der Reservierung\nAnreise in weniger als 30 Tagen\n—\n2.000,00 €",
      "leisten die gesamte Miete, d. h. 2.000,00 €",
      /Anzahlung von 100 %/,
    ],
  ])("asks for the whole rent when the arrival is near (%s)", async (lang, line, validation, intro) => {
    const content = await text({ ...stay, createdAt: new Date("2027-06-20T10:00:00Z") }, { lang });
    expect(content).toContain(line);
    expect(content).toContain(validation);
    expect(content.split("\n").find((x) => intro.test(x))).toBeDefined();
    expect(content).not.toMatch(/Solde du loyer|Balance of the rent|Restbetrag der Miete –/);
    expect(content).toContain(lang === "en" ? "€2,497.00" : lang === "de" ? "2.497,00 €" : "2 497,00 €");
  });

  it("counts the days from the request, in French time", async () => {
    const late = async (createdAt, settings) => (await text({ ...stay, createdAt }, { settings })).includes("Totalité du loyer");
    expect(await late("2027-06-10T21:59:00Z")).toBe(false); // 10 June 23:59 in France: 30 days
    expect(await late("2027-06-10T22:01:00Z")).toBe(true); // 11 June 00:01: 29 days
    const settings = contractDefaults();
    settings.terms.balanceDays = 0;
    expect(await late("2027-07-10T08:00:00Z", settings)).toBe(false);
  });

  it("counts from today for a request without a date", async () => {
    vi.useFakeTimers({ now: new Date("2027-07-01T10:00:00Z"), toFake: ["Date"] });
    const content = await text({ ...stay, createdAt: undefined });
    vi.useRealTimers();
    expect(content).toContain("Totalité du loyer");
  });

  it("runs a long address on, to keep to 2 pages", async () => {
    expect(await text({ ...stay, address: "Résidence A\nBâtiment C\n50000 Ville" })).toContain(
      "Adresse : Résidence A, Bâtiment C, 50000 Ville\n",
    );
  });

  it("uses the rent agreed by the owners, even free", async () => {
    const content = await text({ ...stay, rent: 1000.5 });
    expect(content).toContain("tarif convenu");
    expect(content).toContain("300,15 €");
    expect(content).toContain("700,35 €");
    expect(content).toContain("1 497,50 €");
    expect(await text({ ...stay, rent: 0 })).toContain("tarif convenu\n1 séjour\n0,00 €");
  });

  it("leaves the rent and the total blank when the dates have no price", async () => {
    const prices = pricing();
    prices.seasons = [];
    const content = await text(stay, { prices });
    expect(content).toContain("selon la période\n1 séjour\n………… €");
    expect(content).toMatch(/COÛT TOTAL DU SÉJOUR {2}\(A \+ B\)\n………… €/);
  });

  it("charges the guests beyond the capacity, babies apart", async () => {
    const content = await text({ ...stay, adults: 12, children: 2, babies: 3, options: [] });
    expect(content).toContain("2 p. × 10 n.\n300,00 €");
    expect(await text({ ...stay, adults: 12, children: 0, babies: 3 })).toContain("15 € / pers. / nuit\n—\n—");
  });

  it.each([
    [2, 130, 40],
    [4, 155, 40],
    [5, 200, 85],
    [7, 200, 85],
    [8, 350, 85],
  ])("prices the spa and heating of %i nights", async (nights, spa, heating) => {
    const departure = `2027-07-${10 + nights}`;
    const content = await text({ ...stay, departure, options: ["spa", "chauffage"] });
    expect(content).toContain(`${spa} €\n☒ oui\n${spa},00 €`);
    expect(content).toContain(`${heating} €\n☒ oui\n${heating},00 €`);
  });

  it("warns that charging and horses come on top", async () => {
    const content = await text({ ...stay, options: ["borne", "cheval", "serviettes"] });
    expect(content).toContain("☒ oui\nselon usage");
    expect(content).toContain("☒ oui\nselon nombre");
    expect(content).toContain("132,00 € +");
    expect(content).toContain("2 132,00 € +");
  });

  it("bears a request with almost nothing in it", async () => {
    const content = await text({ arrival: "2027-07-10", departure: "2027-07-11" });
    expect(content).toContain("1 nuit\n");
    expect(await text({ arrival: "2027-07-10", departure: "2027-07-11" }, { lang: "en" })).toContain("1 night\n");
    expect(await text({ arrival: "2027-07-10", departure: "2027-07-11" }, { lang: "de" })).toContain("1 Nacht\n");
    expect(content).toContain("total : 0 pers.");
    expect(await text({ name: "Zoé", arrival: "2027-07-10" })).toContain("____ nuits");
  });

  it("bears a price list without extras", async () => {
    const prices = { ...pricing(), extras: [] };
    const content = await text(stay, { prices });
    expect(content).toContain("selon la durée");
    expect(content).toContain("85 € sem. / 40 € w.-e.");
    expect(content).not.toContain("recharge de véhicule");
    prices.extras = [{ id: "spa-2-semaines", price: 350 }];
    expect(await text(stay, { prices })).toContain("350,00 €");
  });
});

describe("settings", () => {
  it("adapts to the owner and the classification", async () => {
    const settings = contractDefaults();
    Object.assign(settings.owner, { siret: "", civility: "Dr" });
    Object.assign(settings.classement, { number: "", date: "", stars: 1 });
    for (const lang of CONTRACT_LANGS) {
      const content = await text(stay, { lang, settings });
      expect(content).not.toContain("SIRET");
      expect(content).toContain("Dr Maryline COURTEILLE");
      expect(content).not.toMatch(/depuis le|since|seit dem/);
    }
    settings.classement.date = null;
    expect(await text(stay, { settings })).not.toContain("depuis le");
    settings.owner.civility = " Madame ";
    expect(await text(null, { lang: "en", settings })).toContain("Name: Mrs Maryline COURTEILLE");
    expect(await text(null, { lang: "de", settings })).toContain("Name: Frau Maryline COURTEILLE");
  });

  it("writes the hours of each language", () => {
    const hours = (h, lang) => {
      const settings = contractDefaults();
      settings.terms.checkIn = h;
      return contractVars(settings, pricing(), lang).arrivee;
    };
    expect([0, 10, 12, 16].map((h) => hours(h, "en"))).toEqual(["midnight", "10 am", "noon", "4 pm"]);
    expect([hours(16), hours(16, "de")]).toEqual(["16 h", "16 Uhr"]);
  });

  it("documents every variable of the texts", () => {
    const vars = contractVars(contractDefaults(), { extras: [] });
    expect(Object.keys(vars).sort()).toEqual(Object.keys(CONTRACT_VARIABLES).sort());
    expect(vars.menage).toBe("0 €");
    expect(fillVars("{{ acompte }} {{inconnue}}", vars)).toBe("30 % {{inconnue}}");
    expect(fillVars(null, vars)).toBe("");
  });

  it("translates every default article, with the same variables", () => {
    const { articles, translations } = contractDefaults();
    const vars = (t) => [...new Set(t.match(/\{\{\w+\}\}/g))].sort();
    for (const lang of ["en", "de"]) {
      expect(translations[lang].articles).toHaveLength(articles.length);
      articles.forEach((a, i) => expect(vars(translations[lang].articles[i].text), `${lang} ${a.title}`).toEqual(vars(a.text)));
    }
  });

  it("falls back to French for a missing translation", () => {
    const settings = contractDefaults();
    settings.translations.en = { intro: "Hello", articles: [{ title: "Booking" }] };
    const en = localizedTexts(settings, "en");
    expect(en.intro).toBe("Hello");
    expect(en.lodging).toBe(settings.texts.lodging);
    expect(en.articles[0]).toEqual({ title: "Booking", text: settings.articles[0].text });
    expect(en.articles[1]).toEqual(settings.articles[1]);
    settings.translations.en = {};
    expect(localizedTexts(settings, "en").articles).toEqual(settings.articles);
    delete settings.translations;
    expect(localizedTexts(settings, "de").articles).toBe(settings.articles);
  });

  it("gives the public pages only what they show", () => {
    expect(publicContract(contractDefaults())).toEqual({
      depositPercent: 30,
      balanceDays: 30,
      securityDeposit: 350,
      checkIn: 16,
      capacity: 12,
    });
  });
});

describe("normalizeContract", () => {
  const save = (change) => {
    const input = contractDefaults();
    change(input);
    return normalizeContract(input, contractDefaults());
  };

  it("keeps valid settings and completes missing ones", () => {
    expect(normalizeContract(contractDefaults(), contractDefaults())).toEqual(contractDefaults());
    expect(normalizeContract(null, contractDefaults())).toEqual(contractDefaults());
  });

  it("ignores invalid values", () => {
    const value = save((x) => {
      Object.assign(x.terms, { depositPercent: 101, balanceDays: "", securityDeposit: -1, checkIn: "abc" });
      Object.assign(x.classement, { date: "26/04/2022", stars: 9 });
      x.articles = [{}, null];
    });
    expect(value).toEqual(contractDefaults());
    expect(save((x) => (x.terms.securityDeposit = "")).terms.securityDeposit).toBe(350);
  });

  it("reads the amounts as they are typed", () => {
    const value = save((x) => {
      Object.assign(x.terms, { depositPercent: "25", securityDeposit: "1 200,50" });
      x.classement.date = "";
    });
    expect(value.terms).toMatchObject({ depositPercent: 25, securityDeposit: 1200.5 });
    expect(value.classement.date).toBe("");
  });

  it("keeps the translations typed by the owners", () => {
    const value = save((x) => {
      x.translations.en = { intro: " Hello ", articles: [{ title: "Booking", text: 3 }] };
      x.translations.de = { articles: "non" };
    });
    expect(value.translations.en.intro).toBe("Hello");
    expect(value.translations.en.lodging).toBe("");
    expect(value.translations.en.articles[0]).toEqual({ title: "Booking", text: "" });
    expect(value.translations.de.articles).toHaveLength(value.articles.length);
  });

  it("translates older settings, except the texts the owners had changed", () => {
    const defaults = contractDefaults();
    const value = save((x) => {
      delete x.translations;
      x.texts.intro = "Bonjour";
      x.articles[0].text = "Texte changé";
      x.articles.splice(1, 1);
    });
    const { en } = value.translations;
    expect(en.intro).toBe("");
    expect(en.lodging).toBe(defaults.translations.en.lodging);
    expect(en.articles[0]).toEqual({ title: "Booking", text: "" });
    expect(en.articles[1]).toEqual(defaults.translations.en.articles[2]);
    expect(localizedTexts(value, "en").articles[0].text).toBe("Texte changé");
  });

  it("bears defaults without translations nor texts", () => {
    const defaults = contractDefaults();
    delete defaults.translations;
    defaults.texts.intro = undefined;
    expect(normalizeContract({}, defaults).translations.en).toMatchObject({ intro: "", lodging: "" });
  });
});

describe("languages and file names", () => {
  it("only knows its three languages", () => {
    expect(["fr", "en", "de", "es", undefined, ["en"]].map(contractLang)).toEqual(["fr", "en", "de", "fr", "fr", "fr"]);
  });

  it("names the files safely", () => {
    expect(contractFileName(stay, "de")).toBe("mietvertrag-zoe-martin-2027-07-10.docx");
    expect(contractFileName({ name: '../"x"\r\n' })).toBe("contrat-x.docx");
    expect(contractFileName({ name: "李" }, "en")).toBe("contract-locataire.docx");
    expect(contractFileName(null)).toBe("contrat-vierge.docx");
    expect(CONTRACT_LANGS.map(blankContractFileName)).toEqual([
      "contrat-location-manoir-de-la-champagne.docx",
      "rental-contract-manoir-de-la-champagne.docx",
      "mietvertrag-manoir-de-la-champagne.docx",
    ]);
  });
});
