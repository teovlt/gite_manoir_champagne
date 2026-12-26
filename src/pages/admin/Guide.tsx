import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink, Globe, Mail, Phone } from "lucide-react";
import { AdminCard, AdminH2, Icon, type AdminIcon } from "@/components/admin/admin-ui";
import { adminNavGroups, canSee } from "@/components/admin/admin-layout";
import { useAuth } from "@/providers/auth-provider";
import { useSiteData } from "@/providers/site-data-provider";
import { cn } from "@/lib/utils";

/** Who to call when something goes wrong: the developer of the site. */
const SUPPORT = {
  name: "Teo Villet",
  phone: "06 18 21 56 37",
  phoneHref: "tel:+33618215637",
  email: "teo.villet2@gmail.com",
  site: "teovillet.fr",
  siteHref: "https://teovillet.fr",
};

type ScreenDoc = {
  /** What the screen is for, in one sentence. */
  what: string;
  /** What can be changed there. */
  can: string[];
  tip?: ReactNode;
};

/** One entry per screen of the menu (admin-layout); the guide lists them in the menu's order. */
const SCREENS: Record<string, ScreenDoc> = {
  "/admin": {
    what: "La page d'accueil de l'admin : un coup d'œil sur ce qui demande votre attention.",
    can: [
      "Voir le nombre de demandes à traiter et l'événement affiché sur le site",
      "Lire les dernières modifications faites par chacun (qui a changé quoi, et quand)",
      "Repérer un conflit de calendrier (deux réservations sur les mêmes dates)",
    ],
  },
  "/admin/demandes": {
    what: "Toutes les demandes envoyées depuis le formulaire de contact du site : réservations et simples questions.",
    can: [
      "Répondre au visiteur par e-mail (le bouton ouvre votre messagerie, adresse et objet déjà remplis)",
      "Passer une demande en « Répondue », « Confirmée » ou « Refusée »",
      "Écrire une note interne (le visiteur ne la voit jamais)",
      "Télécharger le contrat de location pré-rempli, dans la langue du visiteur (ou en français), et changer le loyer si vous avez convenu d'un autre prix",
    ],
    tip: "« Confirmée » bloque automatiquement les dates dans le calendrier : elles ne sont plus proposées sur le site. Changer ensuite le statut (par exemple en « Refusée ») les libère.",
  },
  "/admin/calendrier": {
    what: "Les dates libres et occupées, telles que les visiteurs les voient sur la page Tarifs.",
    can: [
      "Bloquer des dates à la main (séjour en famille, travaux, réservation reçue par téléphone…)",
      "Relier Abritel, Airbnb ou Booking : leurs réservations arrivent ici toutes les 30 minutes",
      "Copier le lien d'export à coller sur ces plateformes, pour qu'elles voient aussi vos dates bloquées",
    ],
    tip: "Sans le lien d'export collé sur Abritel, une réservation confirmée ici reste libre sur Abritel : c'est à faire une fois pour toutes.",
  },
  "/admin/tarifs": {
    what: "Les prix affichés sur la page Tarifs, qui servent aussi à calculer le loyer du contrat.",
    can: [
      "Changer le prix de chaque formule (semaine, week-end, mid-week) pour chaque saison",
      "Changer les dates des saisons, ajouter une saison (Pâques, ponts…) ou en supprimer une",
      "Traduire le nom et la précision de chaque saison (boutons FR / EN / DE)",
      "Changer le prix des suppléments (draps, spa, chauffage…)",
      "Tester un séjour avec le simulateur avant d'enregistrer",
    ],
    tip: "Un jour ne peut appartenir qu'à une saison. Si des dates n'ont aucune saison, un bandeau rouge le signale en haut de la page, et les réservations sur ces dates arriveront avec un contrat sans loyer.",
  },
  "/admin/contrat": {
    what: "Le contrat Word envoyé avec chaque demande de réservation, et le contrat vierge à télécharger sur le site.",
    can: [
      "Vos coordonnées de propriétaire, le classement, l'acompte, la caution et les horaires",
      "Le texte des conditions générales, et sa traduction en anglais et en allemand",
      "Voir l'aperçu du contrat avant d'enregistrer",
    ],
    tip: "Le visiteur reçoit le contrat dans la langue du site qu'il a utilisé (français, anglais ou allemand). Quand vous modifiez un texte en français, mettez aussi sa traduction à jour avec les boutons EN et DE. Seul un administrateur peut enregistrer des changements ici ; un éditeur peut consulter l'écran.",
  },
  "/admin/contenu": {
    what: "Tous les textes du site, page par page, en français, anglais et allemand.",
    can: [
      "Modifier n'importe quel texte (titres, paragraphes, avis ajoutés à la main…)",
      "Passer d'une langue à l'autre avec les boutons FR / EN / DE ; en anglais et en allemand, le texte français est rappelé pour référence",
      "« Rétablir le texte d'origine » si une modification ne convient pas",
    ],
    tip: "Modifier le français ne change pas l'anglais ni l'allemand : refaites la même modification dans les deux autres langues.",
  },
  "/admin/photos": {
    what: "Les photos de chaque page et des galeries.",
    can: [
      "Ajouter des photos en les glissant depuis l'ordinateur (elles sont redimensionnées toutes seules)",
      "Remplacer une photo par une autre, à la même place (crayon en haut à droite de la photo)",
      "Écrire la légende de chaque photo dans les trois langues (enregistrée dès qu'on quitte la case)",
      "Filtrer par page pour retrouver une photo",
    ],
    tip: "Une case « Ajouter une photo » est un emplacement vide : une image d'attente s'affiche à sa place sur le site. Un bandeau en haut de l'écran les compte.",
  },
  "/admin/livre-d-or": {
    what: "Les pages scannées du livre d'or que les visiteurs feuillettent sur le site.",
    can: [
      "Ajouter des pages (photo ou scan d'une nouvelle page du carnet)",
      "Changer l'ordre en glissant les pages, ou avec les flèches (enregistré aussitôt)",
      "Retirer une page",
    ],
  },
  "/admin/banniere": {
    what: "Le bandeau affiché en haut du site pour annoncer quelque chose (promotion, fête, fermeture…).",
    can: [
      "Créer un événement avec ses dates : il s'affiche et disparaît tout seul",
      "Le traduire et voir l'aperçu dans chaque langue",
      "Le mettre en pause sans le supprimer",
    ],
    tip: "Un avertissement apparaît si l'anglais ou l'allemand manque : le texte français s'afficherait alors aux visiteurs étrangers.",
  },
  "/admin/parametres": {
    what: "Les informations de contact affichées partout sur le site.",
    can: ["Téléphone, adresse, lien vers l'annonce Abritel", "La position du manoir sur la carte et pour le GPS"],
  },
  "/admin/utilisateurs": {
    what: "Les personnes qui peuvent se connecter à l'admin.",
    can: [
      "Inviter quelqu'un de la famille (il reçoit un e-mail pour choisir son mot de passe)",
      "Choisir son rôle : « Éditeur » ou « Administrateur »",
      "Envoyer un lien pour changer de mot de passe, ou retirer un accès",
    ],
  },
  "/admin/emails": {
    what: "Le texte des e-mails envoyés automatiquement (accusé de réception au visiteur, alerte de nouvelle demande…).",
    can: [
      "Changer l'objet et le texte de chaque e-mail",
      "L'accusé de réception existe en français, anglais et allemand : le visiteur le reçoit dans la langue du site qu'il utilisait",
      "Envoyer un e-mail de test, revenir au texte d'origine en un clic",
    ],
    tip: "Les mots entre accolades, comme {{nom}}, sont remplacés automatiquement : gardez-les tels quels.",
  },
  "/admin/compte": {
    what: "Vos informations de connexion.",
    can: ["Changer votre nom, votre e-mail ou votre mot de passe"],
  },
  "/admin/dev": {
    what: "Les réglages techniques : sauvegardes, maintenance, journal du serveur.",
    can: ["Réservé au développeur du site"],
  },
};

const GOLDEN_RULES: { icon: keyof typeof AdminIcon; title: string; text: string }[] = [
  {
    icon: "edit",
    title: "Enregistrez",
    text: "Textes, prix et réglages ne partent sur le site qu'après un clic sur « Enregistrer ». Les ajouts de photos, les légendes et les changements de statut s'appliquent, eux, aussitôt.",
  },
  {
    icon: "content",
    title: "Pensez aux trois langues",
    text: "Le site existe en français, anglais et allemand. Une modification en français ne se recopie pas : refaites-la en EN et en DE.",
  },
  {
    icon: "photos",
    title: "Pas d'emplacement vide",
    text: "Une photo retirée laisse une image d'attente sur le site. Remplacez-la plutôt que de la supprimer.",
  },
  {
    icon: "pricing",
    title: "Tous les jours ont un prix",
    text: "Chaque jour de l'année doit être dans une saison, sinon le contrat arrive sans loyer. Le bandeau rouge des Tarifs vous prévient.",
  },
  {
    icon: "shield",
    title: "Rien n'est irréparable",
    text: "Chaque modification est notée (tableau de bord) et le site est sauvegardé. En cas de doute, appelez avant de tout refaire.",
  },
];

const BOOKING_STEPS: [string, string][] = [
  ["Le visiteur envoie une demande", "Depuis la page Contact, avec ses dates, le nombre de personnes et les options souhaitées."],
  [
    "Vous recevez un e-mail",
    "Avec le détail de la demande, le loyer calculé selon la grille des tarifs et le contrat Word déjà rempli en pièce jointe, dans la langue du visiteur (et en français pour vous s'il a écrit dans une autre langue).",
  ],
  ["Vous répondez", "Dans Demandes : relisez, ajustez le loyer si besoin, téléchargez le contrat et envoyez-le au visiteur."],
  [
    "Vous confirmez",
    "Le bouton « Confirmée » bloque les dates : elles disparaissent du calendrier du site, et d'Abritel si le lien d'export y est collé.",
  ],
];

const TRANSLATE: { what: string; where: string; to: string }[] = [
  { what: "Les textes des pages", where: "Contenu des pages", to: "/admin/contenu" },
  { what: "Les légendes des photos", where: "Photos & médias", to: "/admin/photos" },
  { what: "Les événements du bandeau", where: "Bannière & événements", to: "/admin/banniere" },
  { what: "Les noms et précisions des saisons", where: "Tarifs", to: "/admin/tarifs" },
  { what: "L'accusé de réception envoyé au visiteur", where: "Modèles d'e-mails", to: "/admin/emails" },
  { what: "Les textes et articles du contrat de location", where: "Contrat", to: "/admin/contrat" },
];

const ROUTINE: { when: string; items: string[] }[] = [
  {
    when: "Chaque semaine",
    items: [
      "Traiter les nouvelles demandes, et passer celles qui sont réglées en « Confirmée » ou « Refusée »",
      "Jeter un œil au tableau de bord : un conflit de calendrier y apparaît",
    ],
  },
  {
    when: "Chaque saison",
    items: [
      "Mettre à jour le bandeau : retirer les événements passés, annoncer les prochains",
      "Ajouter quelques photos récentes (jardin en fleurs, décoration de Noël…)",
      "Scanner les nouvelles pages du livre d'or",
    ],
  },
  {
    when: "Chaque année, avant d'ouvrir les réservations",
    items: [
      "Vérifier les dates des saisons (Pâques et les ponts changent chaque année) et les prix",
      "Relire le contrat : classement, caution, horaires",
      "M'envoyer les nouveaux chiffres des avis Google et Abritel",
    ],
  },
];

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "Je me suis trompée en modifiant un texte ou un prix. Que faire ?",
    a: "Remettez l'ancienne valeur et enregistrez. Dans Contenu des pages, « Rétablir le texte d'origine » remet le texte de départ ; pour un e-mail automatique, « Revenir au texte d'origine ». En cas de doute, appelez-moi : le site est sauvegardé et je peux tout restaurer.",
  },
  {
    q: "Mes modifications sont-elles visibles tout de suite ?",
    a: "Oui, dès que vous cliquez sur « Enregistrer ». Rechargez la page du site (touche F5) pour les voir.",
  },
  {
    q: "Comment traduire un texte si je ne parle pas anglais ou allemand ?",
    a: (
      <>
        Copiez le texte français dans un traducteur comme <OutLink href="https://www.deepl.com/translator">DeepL</OutLink> ou{" "}
        <OutLink href="https://translate.google.fr">Google Traduction</OutLink>, puis collez le résultat dans la case EN ou DE. Une
        traduction automatique vaut mieux qu'un texte resté en français.
      </>
    ),
  },
  {
    q: "Comment ajouter une saison, par exemple Pâques ?",
    a: (
      <>
        Dans <GuideLink to="/admin/tarifs">Tarifs</GuideLink>, raccourcissez d'abord la saison qui couvre déjà ces dates, puis cliquez sur «
        Ajouter une saison », donnez-lui un nom (dans les trois langues), ses dates et ses prix.
      </>
    ),
  },
  {
    q: "Un contrat est arrivé sans loyer. Pourquoi ?",
    a: (
      <>
        Les dates du séjour ne sont dans aucune saison. Ajoutez-les dans <GuideLink to="/admin/tarifs">Tarifs</GuideLink>, ou écrivez le
        loyer convenu directement sur la demande dans <GuideLink to="/admin/demandes">Demandes</GuideLink> (« Modifier ») puis retéléchargez
        le contrat.
      </>
    ),
  },
  {
    q: "La famille vient une semaine : comment empêcher les réservations ?",
    a: (
      <>
        Dans <GuideLink to="/admin/calendrier">Calendrier</GuideLink>, rubrique « Bloquer des dates ». Les visiteurs verront ces dates comme
        occupées.
      </>
    ),
  },
  {
    q: "Quelle photo choisir pour qu'elle rende bien ?",
    a: "Une photo en largeur (paysage), nette et lumineuse. Elle est recadrée au format 4:3 sur le site : évitez de coller le sujet au bord. Pas besoin de la réduire, le site s'en charge.",
  },
  {
    q: "Comment donner accès à l'admin à quelqu'un de la famille ?",
    a: (
      <>
        Un administrateur l'invite depuis <GuideLink to="/admin/utilisateurs">Utilisateurs</GuideLink>. « Éditeur » peut tout modifier sauf
        les comptes, les e-mails automatiques et le contrat ; « Administrateur » peut tout faire.
      </>
    ),
  },
  {
    q: "Un visiteur dit ne pas avoir reçu de réponse automatique.",
    a: "Demandez-lui de regarder dans ses courriers indésirables (spam). Sa demande est de toute façon dans Demandes. Si plusieurs visiteurs le signalent, appelez-moi.",
  },
  {
    q: "J'ai oublié mon mot de passe.",
    a: "Sur la page de connexion, cliquez sur « Mot de passe oublié ? » : un lien arrive par e-mail pour en choisir un nouveau.",
  },
  {
    q: "Les notes Google et Abritel, ou le nombre d'avis, ne sont plus à jour.",
    a: "Ces chiffres ne se modifient pas depuis l'admin : envoyez-moi les nouveaux chiffres et je les mets à jour.",
  },
  {
    q: "Le site affiche « maintenance » ou ne s'ouvre plus.",
    a: "Ne touchez à rien et appelez-moi : c'est de mon côté.",
  },
];

const TOC: [string, string][] = [
  ["regles", "Les règles d'or"],
  ["acces", "Accès rapides"],
  ["reservation", "Une réservation, étape par étape"],
  ["ecrans", "Chaque écran en détail"],
  ["langues", "Les trois langues"],
  ["google", "Être trouvé sur Google"],
  ["entretien", "L'entretien régulier"],
  ["faq", "Questions fréquentes"],
];

function GuideLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-semibold text-clay underline decoration-clay/30 underline-offset-2 hover:decoration-clay">
      {children}
    </Link>
  );
}

function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-semibold text-clay underline decoration-clay/30 underline-offset-2 hover:decoration-clay"
    >
      {children}
      <ExternalLink className="size-3" aria-hidden="true" />
    </a>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <AdminH2 className="mb-1.5">{title}</AdminH2>
      {lead && <p className="mb-4 max-w-[760px] text-[13.5px] text-stone">{lead}</p>}
      {children}
    </section>
  );
}

const GroupLabel = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[1px] text-stone">{children}</p>
);

function SupportCard({ className }: { className?: string }) {
  const line =
    "flex items-center gap-3 rounded-xl border border-line bg-cream px-4 py-3 text-[14.5px] font-semibold text-ink transition-colors hover:border-khaki hover:text-ink";
  return (
    <AdminCard className={cn("flex flex-col gap-4 border-clay/30 bg-[#FBF3EA] p-6", className)}>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.6px] text-clay">Un problème, une question ?</p>
        <p className="mt-1 text-[14px] text-umber">
          Contactez {SUPPORT.name}, qui a créé le site : un bug, quelque chose d'introuvable, une modification que l'admin ne permet pas…
        </p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3">
        <a href={SUPPORT.phoneHref} className={line}>
          <Phone className="size-4 shrink-0 text-clay" aria-hidden="true" />
          {SUPPORT.phone}
        </a>
        <a href={`mailto:${SUPPORT.email}?subject=${encodeURIComponent("Site du Manoir de la Champagne")}`} className={cn(line, "min-w-0")}>
          <Mail className="size-4 shrink-0 text-clay" aria-hidden="true" />
          <span className="truncate">{SUPPORT.email}</span>
        </a>
        <a href={SUPPORT.siteHref} target="_blank" rel="noreferrer" className={line}>
          <Globe className="size-4 shrink-0 text-clay" aria-hidden="true" />
          {SUPPORT.site}
          <ExternalLink className="ml-auto size-3.5 text-stone" aria-hidden="true" />
        </a>
      </div>
    </AdminCard>
  );
}

/** Admin › Guide & aide: how the admin works, screen by screen, for the owners and their family. */
export function AdminGuide() {
  const { user } = useAuth();
  const { data } = useSiteData();
  // Same rubrics and order as the menu, without the guide itself and the screens this user can't open.
  const groups = adminNavGroups
    .map((g) => ({ ...g, items: g.items.filter((item) => canSee(item, user) && SCREENS[item.to]) }))
    .filter((g) => g.items.length);
  const emptyPhotos = data.photos.filter((p) => p.key && !p.url).length;

  return (
    <div className="flex max-w-[1000px] flex-col gap-12">
      <section className="flex flex-col gap-5">
        <p className="max-w-[740px] text-[15px] leading-relaxed text-ink-soft">
          Ce guide explique à quoi sert chaque écran de l'administration et ce que vous pouvez y modifier. Tout ce que vous changez ici
          apparaît sur le site dès que vous enregistrez. Pas d'inquiétude : rien ne peut être cassé définitivement, le site est sauvegardé.
        </p>
        <SupportCard />
        <nav aria-label="Sommaire du guide" className="flex flex-wrap gap-2">
          {TOC.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full border border-line-strong bg-cream px-3.5 py-1.5 text-[13px] font-semibold text-umber transition-colors hover:border-khaki hover:text-ink"
            >
              {label}
            </a>
          ))}
        </nav>
      </section>

      <Section id="regles" title="Les règles d'or" lead="Cinq réflexes qui évitent presque toutes les mauvaises surprises.">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GOLDEN_RULES.map((r) => (
            <li key={r.title}>
              <AdminCard className="flex h-full gap-3.5 p-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-wheat text-clay">
                  <Icon name={r.icon} size={17} strokeWidth={1.8} />
                </span>
                <span className="flex flex-col gap-1">
                  <strong className="text-[14.5px] text-ink">{r.title}</strong>
                  <span className="text-[13.5px] leading-relaxed text-umber">{r.text}</span>
                </span>
              </AdminCard>
            </li>
          ))}
        </ol>
        {emptyPhotos > 0 && (
          <AdminCard className="mt-3 flex flex-wrap items-center gap-3 border-clay/40 bg-[#FBEDE4] px-5 py-4 text-[13.5px] text-[#7A3A1F]">
            <Icon name="alert" size={18} className="text-clay" />
            <span className="flex-1">
              <strong className="text-[#5E2A14]">
                En ce moment, {emptyPhotos} emplacement{emptyPhotos > 1 ? "s" : ""} photo {emptyPhotos > 1 ? "sont vides" : "est vide"}
              </strong>{" "}
              : une image d'attente s'affiche à {emptyPhotos > 1 ? "leur" : "sa"} place sur le site.
            </span>
            <GuideLink to="/admin/photos">Les compléter</GuideLink>
          </AdminCard>
        )}
      </Section>

      <Section id="acces" title="Accès rapides" lead="Rangés comme le menu de gauche. Cliquez pour aller directement à l'écran.">
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <div key={g.label ?? "main"}>
              <GroupLabel>{g.label ?? "Général"}</GroupLabel>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
                {g.items.map((s) => (
                  <Link
                    key={s.to}
                    to={s.to}
                    className="flex items-center gap-3 rounded-[14px] border border-line-strong bg-cream px-4 py-3 text-[13.5px] font-semibold text-ink transition hover:-translate-y-0.5 hover:border-khaki hover:text-ink"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-wheat text-clay">
                      <Icon name={s.icon} size={16} strokeWidth={1.8} />
                    </span>
                    {s.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="reservation" title="Une réservation, étape par étape" lead="Du formulaire du site jusqu'aux dates bloquées.">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BOOKING_STEPS.map(([title, text], i) => (
            <li key={title}>
              <AdminCard className="flex h-full flex-col gap-2 p-5">
                <span className="flex size-8 items-center justify-center rounded-full bg-clay font-serif text-[15px] text-cream">
                  {i + 1}
                </span>
                <strong className="text-[14.5px] text-ink">{title}</strong>
                <span className="text-[13.5px] leading-relaxed text-umber">{text}</span>
              </AdminCard>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="ecrans" title="Chaque écran en détail" lead="Dans le même ordre et les mêmes rubriques que le menu de gauche.">
        <div className="flex flex-col gap-8">
          {groups.map((g) => (
            <div key={g.label ?? "main"} className="flex flex-col gap-3">
              <GroupLabel>{g.label ?? "Général"}</GroupLabel>
              {g.items.map((s) => {
                const doc = SCREENS[s.to];
                return (
                  <AdminCard key={s.to} className="flex flex-col gap-3 p-5 sm:flex-row sm:gap-5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-wheat text-clay">
                      <Icon name={s.icon} size={19} strokeWidth={1.8} />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h3 className="font-serif text-[19px] font-medium text-ink">{s.label}</h3>
                        <Link
                          to={s.to}
                          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-clay hover:text-[#8A3B22]"
                        >
                          Ouvrir <ArrowRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                      <p className="text-[14px] text-ink-soft">{doc.what}</p>
                      <ul className="flex list-disc flex-col gap-1 pl-5 text-[13.5px] text-umber marker:text-clay">
                        {doc.can.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                      {doc.tip && (
                        <p className="rounded-[10px] bg-sand px-3.5 py-2.5 text-[13px] text-umber">
                          <strong className="text-ink">Bon à savoir : </strong>
                          {doc.tip}
                        </p>
                      )}
                    </div>
                  </AdminCard>
                );
              })}
            </div>
          ))}
        </div>
      </Section>

      <Section
        id="langues"
        title="Les trois langues"
        lead="Le site existe en français, anglais et allemand. Un texte resté en français sur la version anglaise ou allemande fait vite négligé auprès des visiteurs étrangers."
      >
        <AdminCard className="flex flex-col gap-4 p-5">
          <p className="text-[14px] text-ink-soft">
            Chaque fois que vous modifiez ou ajoutez quelque chose en français, refaites-le en <strong>EN</strong> et en <strong>DE</strong>{" "}
            avec les boutons de langue de l'écran. Voici ce qui se traduit :
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {TRANSLATE.map((t) => (
              <li
                key={t.what}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] bg-sand px-3.5 py-2.5 text-[13.5px]"
              >
                <span className="text-ink">{t.what}</span>
                <GuideLink to={t.to}>{t.where}</GuideLink>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-umber">
            Ne se traduisent pas : les pages du livre d'or (des images) et les avis Google et Abritel, déjà traduits.
          </p>
        </AdminCard>
      </Section>

      <Section
        id="google"
        title="Être trouvé sur Google"
        lead="Trois choses en dehors de cette admin, gratuites, qui comptent pour les réservations."
      >
        <div className="grid gap-3 lg:grid-cols-3">
          <AdminCard className="flex flex-col gap-2 p-5">
            <strong className="text-[14.5px] text-ink">Google Search Console</strong>
            <p className="text-[13.5px] leading-relaxed text-umber">
              Montre ce que les gens tapent sur Google avant d'arriver sur le site, combien de fois il apparaît, et prévient en cas de
              problème. Ouvrez <OutLink href="https://search.google.com/search-console">Search Console</OutLink> avec votre compte Google.
            </p>
            <p className="text-[13px] text-umber">
              Pas encore d'accès ? Envoyez-moi l'adresse Gmail à ajouter. Le plan du site à y déclarer est{" "}
              <code className="break-all rounded bg-sand px-1 py-0.5 text-[12.5px]">{window.location.origin}/sitemap.xml</code>.
            </p>
          </AdminCard>
          <AdminCard className="flex flex-col gap-2 p-5">
            <strong className="text-[14.5px] text-ink">Fiche Google (Maps)</strong>
            <p className="text-[13.5px] leading-relaxed text-umber">
              La fiche affichée à droite des résultats de recherche et sur Maps, avec la note et les avis. Depuis{" "}
              <OutLink href="https://business.google.com">Google Business Profile</OutLink> : ajoutez des photos et répondez à chaque avis,
              même en deux lignes. Google le remarque, les visiteurs aussi.
            </p>
          </AdminCard>
          <AdminCard className="flex flex-col gap-2 p-5">
            <strong className="text-[14.5px] text-ink">Ce qui aide vraiment</strong>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[13.5px] text-umber marker:text-clay">
              <li>Des textes complets et à jour, dans les trois langues</li>
              <li>Des photos récentes, avec une légende qui dit ce qu'on voit</li>
              <li>Des avis réguliers : pensez à demander un avis Google en fin de séjour</li>
            </ul>
          </AdminCard>
        </div>
      </Section>

      <Section id="entretien" title="L'entretien régulier" lead="Un pense-bête pour que le site reste juste au fil de l'année.">
        <div className="grid gap-3 lg:grid-cols-3">
          {ROUTINE.map((r) => (
            <AdminCard key={r.when} className="flex flex-col gap-2.5 p-5">
              <strong className="text-[14.5px] text-ink">{r.when}</strong>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[13.5px] text-umber marker:text-clay">
                {r.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </AdminCard>
          ))}
        </div>
      </Section>

      <Section id="faq" title="Questions fréquentes" lead="Cliquez sur une question pour voir la réponse.">
        <div className="flex flex-col gap-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-[14px] border border-line-strong bg-cream open:border-khaki">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[14.5px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                {f.q}
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-wheat text-clay transition-transform group-open:rotate-45"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <div className="px-5 pb-4 text-[14px] leading-relaxed text-umber">{f.a}</div>
            </details>
          ))}
        </div>
      </Section>

      <SupportCard />
    </div>
  );
}
