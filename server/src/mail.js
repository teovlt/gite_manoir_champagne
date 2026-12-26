import { config } from "./config.js";
import { renderTemplate } from "./mail-templates.js";
import { contentSchema, getContractSettings, getSetting } from "./db.js";
import { buildContract, contractFileName, contractLang } from "./contract.js";
import { quoteStay } from "./pricing.js";

export const mailEnabled = Boolean(config.mail);

/** Sends an e-mail through the Resend HTTP API (no-op when RESEND_API_KEY is not set). */
export async function send({ to, replyTo, subject, text, html, attachments, timeout = 15_000 }) {
  if (!config.mail) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.mail.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: config.mail.from, to, subject, text, ...(html && { html }), ...(replyTo && { reply_to: replyTo }), ...(attachments && { attachments }) }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`Resend ${res.status}: ${body.message ?? res.statusText}`);
  }
}

const guestsText = (r) =>
  [r.adults && `${r.adults} adulte(s)`, r.children && `${r.children} enfant(s)`, r.babies && `${r.babies} bébé(s)`].filter(Boolean).join(", ") || "—";

const OPTION_LABELS = { draps: "Location de draps", serviettes: "Linge de toilette", spa: "Spa", chauffage: "Forfait chauffage", borne: "Recharge véhicule électrique", cheval: "Cheval au pré" };
const optionsText = (r) => (r.options?.length ? r.options.map((o) => OPTION_LABELS[o] ?? o).join(", ") : "aucune");

/**
 * Filled rental contract (.docx) for a booking request, as Resend attachments: in the visitor's
 * language, to send them, plus the French version for the owners when the visitor wrote in another one.
 */
async function contractAttachments(r) {
  if (r.kind === "question" || !r.arrival || !r.departure) return [];
  const [pricing, settings, site] = await Promise.all([getSetting("pricing"), getContractSettings(), getSetting("site", contentSchema.settings)]);
  const langs = [...new Set([contractLang(r.lang), "fr"])];
  return Promise.all(
    langs.map(async (lang) => ({
      filename: contractFileName(r, lang),
      content: (await buildContract({ pricing, settings, site, request: r, lang })).toString("base64"),
    })),
  );
}

/** E-mails the owners when a booking request arrives (needs NOTIFY_EMAIL). */
export async function notifyNewRequest(r) {
  if (!config.mail?.to) return;
  const quote = r.kind === "question" ? null : quoteStay(await getSetting("pricing"), r.arrival, r.departure);
  const vars = {
    // Without a season covering the dates, the contract arrives with the rent left blank.
    loyer: !r.arrival || !r.departure
      ? "—"
      : quote
        ? `${quote.total.toLocaleString("fr-FR")} € (${quote.label})`
        : "pas de prix pour ces dates (aucune saison ne les couvre dans Admin › Tarifs) : loyer, acompte et solde à compléter dans le contrat",
    nom: r.name,
    email: r.email,
    dates: r.dates ?? "—",
    voyageurs: guestsText(r),
    telephone: r.phone || "—",
    adresse: r.address ? r.address.replace(/\s*\n\s*/g, ", ") : "—",
    options: optionsText(r),
    langue: r.lang.toUpperCase(),
    message: r.message ?? "",
    lien_admin: `${config.publicUrl}/admin/demandes`,
  };
  const mail = await renderTemplate(r.kind === "question" ? "newQuestion" : "newRequest", "fr", vars);
  // A broken contract must never stop the owners from hearing about the request.
  const contracts = await contractAttachments(r).catch((err) => (console.error("[contract]", err.message), []));
  await send({ to: config.mail.to, replyTo: r.email, ...mail, ...(contracts.length && { attachments: contracts }) });
}

/** Automatic acknowledgement sent to the guest, in the language of the site they used. */
export async function acknowledgeRequest(r) {
  await send({ to: r.email, replyTo: config.mail?.to, ...(await renderTemplate("ack", r.lang, { nom: r.name })) });
}

const frDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Warns the owners that a platform booking overlaps a stay of the site (needs NOTIFY_EMAIL). */
export async function notifyConflicts(conflicts) {
  if (!config.mail?.to || !conflicts.length) return;
  const liste = conflicts
    .map(
      (c) =>
        `• ${c.external.platform} : ${frDay(c.external.start)} → ${frDay(c.external.end)} (${c.external.label})\n` +
        `  chevauche « ${c.local.label} » : ${frDay(c.local.start)} → ${frDay(c.local.end)}`,
    )
    .join("\n");
  await send({ to: config.mail.to, ...(await renderTemplate("conflicts", "fr", { liste, lien_admin: `${config.publicUrl}/admin/calendrier` })) });
}

const tokenLink = (page, token) => `${config.publicUrl}/admin/${page}?token=${token}`;

export async function sendPasswordReset(user, token) {
  await send({ to: user.email, ...(await renderTemplate("passwordReset", "fr", { nom: user.name, lien: tokenLink("reinitialiser", token) })) });
}

export async function sendInvitation(user, token, invitedBy) {
  await send({
    to: user.email,
    ...(await renderTemplate("invitation", "fr", { nom: user.name, invite_par: invitedBy, lien: tokenLink("reinitialiser", token) })),
  });
}

export async function sendEmailChange(user, newEmail, token) {
  await send({
    to: newEmail,
    ...(await renderTemplate("emailChange", "fr", { nom: user.name, nouvel_email: newEmail, lien: tokenLink("confirmer-email", token) })),
  });
}
