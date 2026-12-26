import type { Translated } from "./locale";

export type PhotoSection = "accueil" | "gite" | "jardins" | "region";

export interface Photo {
  id?: string;
  key: string | null;
  section: PhotoSection;
  alt: Translated;
  url: string | null;
}

export interface Formula {
  id: string;
  name: Translated;
  duration: Translated;
  /** Length of the stay, used to work out the rent of a stay (7 = week). */
  nights: number;
  /** Price per season id; null when the formula is not offered that season. */
  prices: Record<string, number | null>;
}

/** Day and month, the same every year: "07-03". */
export interface SeasonRange {
  from: string;
  to: string;
}

export interface Season {
  id: string;
  name: Translated;
  /** Inclusive; a range may run over New Year (18 December → 1 January). */
  ranges: SeasonRange[];
  /** Minimum stay or other rule, shown under the dates. */
  note: Translated;
}

/** Rent of a stay worked out from the price list (admin). */
export interface StayQuote {
  total: number;
  label: string;
}

export interface Extra {
  id: string;
  label: Translated;
  price: number;
  unit: Translated;
}

export interface Pricing {
  formulas: Formula[];
  seasons: Season[];
  extras: Extra[];
}

export interface NavLink {
  label: Translated;
  href: string;
}

export interface SiteEvent {
  id: string;
  title: Translated;
  startDate: string;
  endDate: string;
  text: Translated;
  link: string;
  active: boolean;
}

export interface ContentField {
  key: string;
  label: string;
  type: "text" | "textarea";
  value: Translated;
}

export interface ContentPage {
  id: string;
  label: string;
  path: string;
  sections: { title: string; fields: ContentField[] }[];
}

/** page → key → value, for one language */
export type PageValues = Record<string, Record<string, string>>;
/** lang → page → key → value */
export type ContentValues = Record<string, PageValues>;

export interface SiteSettings {
  phone: string;
  address: string;
  abritelUrl: string;
  location: { lat: number; lng: number; zoom: number };
}

export interface SiteData {
  content: ContentValues;
  navLinks: NavLink[];
  photos: Photo[];
  pricing: Pricing;
  banner: SiteEvent | null;
  settings: SiteSettings;
  /** Conditions of the rental contract shown on the public pages (admin › Contrat). */
  contract: PublicContract;
  /** Pages of the guestbook (image URLs), in reading order. */
  guestbook: string[];
}

export interface PublicContract {
  depositPercent: number;
  balanceDays: number;
  securityDeposit: number;
  checkIn: number;
  capacity: number;
}

/** Admin › Contrat — see server/src/contract.js and shared/contract.json. */
export interface ContractSettings {
  owner: { civility: string; name: string; email: string; siret: string; payableTo: string; signCity: string };
  classement: { number: string; date: string; stars: number; capacity: number };
  terms: {
    depositPercent: number;
    balanceDays: number;
    securityDeposit: number;
    securityDepositMethod: string;
    checkIn: number;
    checkOut: number;
    cancellationDays: number;
    reminderDays: number;
    depositReturnDays: number;
    paymentMethods: string;
  };
  texts: { intro: string; lodging: string; rentIncludes: string };
  articles: { title: string; text: string }[];
  /** English and German versions of the texts, article by article; an empty text falls back to the French one. */
  translations: Record<"en" | "de", ContractTranslation>;
}

export interface ContractTranslation {
  intro: string;
  lodging: string;
  rentIncludes: string;
  paymentMethods: string;
  securityDepositMethod: string;
  articles: { title: string; text: string }[];
}

export type RequestStatus = "nouvelle" | "repondue" | "confirmee" | "refusee";

export interface BookingRequest {
  id: string;
  /** Missing on requests sent before questions existed: those are bookings. */
  kind?: "booking" | "question";
  name: string;
  email: string;
  arrival: string | null;
  departure: string | null;
  dates: string | null;
  adults: number | null;
  children: number | null;
  /** Under 2, not counted in the house capacity. */
  babies?: number | null;
  phone?: string | null;
  address?: string | null;
  options?: string[];
  message: string | null;
  lang: string;
  note?: string;
  status: RequestStatus;
  blockId?: string | null;
  /** Rent set by the owners for the contract; otherwise `quote` is used. */
  rent?: number | null;
  quote?: StayQuote | null;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  userName: string;
  message: string;
  /** "login" for sign-ins, shown lighter than changes to the site. */
  kind?: "change" | "login";
  createdAt: string;
  /** Number of identical entries merged into this line. */
  count?: number;
}

/** Developer is above administrator: everything an administrator does, plus the developer space. */
export type UserRole = "editor" | "admin" | "developer";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string | null;
  pending: boolean;
  /** Suspended from the developer space: cannot sign in. */
  disabled?: boolean;
  /** New address waiting for confirmation through the link sent to it. */
  pendingEmail: string | null;
}

export type MailLang = "fr" | "en" | "de";

export interface MailTemplate {
  id: string;
  label: string;
  description: string;
  audience: string;
  langs: MailLang[];
  variables: { key: string; label: string }[];
  sample: Record<string, string>;
  defaults: Partial<Record<MailLang, { subject: string; body: string }>>;
  custom: Partial<Record<MailLang, { subject: string; body: string }>>;
}

/** A platform booking overlapping a stay of the site or a hand-blocked period. */
export interface CalendarConflict {
  key: string;
  /** Same dates on both sides: often just the platform re-exporting the site's own dates. */
  exact: boolean;
  local: { id: string; start: string; end: string; label: string; source: "manual" | "request" };
  external: { start: string; end: string; label: string; platform: string };
}

export interface AvailabilityBlock {
  id?: string;
  start: string;
  end: string;
  label?: string;
  source?: "manual" | "ical" | "request";
  feed?: string | null;
}
