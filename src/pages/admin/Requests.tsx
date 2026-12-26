import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminCard, Icon, PillTabs } from "@/components/admin/admin-ui";
import { KindBadge, RequestStatusBadge, guestsLabel, isQuestion, statusLabels } from "@/components/admin/request-status";
import { api } from "@/lib/api";
import { formatPeriodShort, formatRelative } from "@/lib/format";
import type { BookingRequest, RequestStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/admin/confirm-dialog";

type Filter = "all" | RequestStatus;
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "Toutes" },
  ...(Object.entries(statusLabels) as [RequestStatus, string][]).map(([id, label]) => ({ id, label })),
];

const replySubject = {
  fr: "Votre séjour au Manoir de la Champagne",
  en: "Your stay at the Manoir de la Champagne",
  de: "Ihr Aufenthalt im Manoir de la Champagne",
} as Record<string, string>;

/** Option ids sent by the contact form (see server/src/contract.js). */
const optionLabels: Record<string, string> = {
  draps: "Draps",
  serviettes: "Linge de toilette",
  spa: "Spa",
  chauffage: "Chauffage",
  borne: "Recharge voiture",
  cheval: "Cheval au pré",
};

const questionSubject = {
  fr: "Votre message au Manoir de la Champagne",
  en: "Your message to the Manoir de la Champagne",
  de: "Ihre Nachricht an das Manoir de la Champagne",
} as Record<string, string>;

/** Languages of the rental contract (server/src/contract.js), as written in the help texts. */
const LANG_NAMES = { fr: "français", en: "anglais", de: "allemand" };
const contractLang = (lang: string) => (lang === "en" || lang === "de" ? lang : "fr");

/** Rent written in the contract: from the price list, or the amount agreed with the guest. */
function RentField({ r, onChange }: { r: BookingRequest; onChange: () => void }) {
  const custom = typeof r.rent === "number";
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(custom ? String(r.rent) : String(r.quote?.total ?? ""));
  const [busy, setBusy] = useState(false);

  const save = async (rent: string | null) => {
    setBusy(true);
    try {
      await api.patch(`/api/admin/requests/${r.id}/rent`, { rent });
      toast.success(rent === null ? "Loyer de la grille rétabli." : "Loyer enregistré : il figure dans le contrat.");
      setEditing(false);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (editing)
    return (
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save(value);
        }}
      >
        <input
          autoFocus
          inputMode="decimal"
          aria-label="Loyer du séjour en euros"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-[96px] rounded-lg border border-line-strong bg-cream px-2 py-1 text-right text-[13px] outline-none focus-visible:border-sage-dark"
        />
        €
        <button type="submit" disabled={busy} className="font-semibold text-clay disabled:opacity-50">
          OK
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-stone hover:text-ink">
          Annuler
        </button>
      </form>
    );

  const amount = custom ? r.rent! : r.quote?.total;
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      {amount !== undefined ? (
        <strong className="font-semibold">{amount.toLocaleString("fr-FR")} €</strong>
      ) : (
        <span className="text-clay">pas de prix pour ces dates</span>
      )}
      <span className="text-stone">{custom ? "tarif convenu" : r.quote?.label}</span>
      <button type="button" onClick={() => setEditing(true)} className="font-semibold text-clay hover:text-[#8A3B22]">
        Modifier
      </button>
      {custom && (
        <button type="button" disabled={busy} onClick={() => save(null)} className="text-stone hover:text-ink">
          Revenir à la grille
        </button>
      )}
    </span>
  );
}

function RequestCard({ r, onChange }: { r: BookingRequest; onChange: () => void }) {
  const confirm = useConfirm();
  const [note, setNote] = useState(r.note ?? "");
  const [busy, setBusy] = useState(false);

  const savedNote = r.note ?? "";
  const question = isQuestion(r);
  const guestLang = contractLang(r.lang);
  const subjects = question ? questionSubject : replySubject;
  const update = async (status: RequestStatus) => {
    setBusy(true);
    try {
      await api.patch(`/api/admin/requests/${r.id}`, { status, note });
      if (status === r.status) toast.success("Note enregistrée.");
      else
        toast.success(
          status === "confirmee" && r.arrival ? "Séjour confirmé — les dates sont bloquées dans le calendrier." : "Statut mis à jour.",
        );
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (
      !(await confirm({
        title: question ? "Supprimer la question ?" : "Supprimer la demande ?",
        message: `${question ? "La question" : "La demande"} de ${r.name} sera supprimée définitivement.`,
        confirmLabel: "Supprimer",
        danger: true,
      }))
    )
      return;
    try {
      await api.delete(`/api/admin/requests/${r.id}`);
      toast.success("Demande supprimée.");
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const btn = "rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors disabled:opacity-50";

  return (
    <AdminCard className={cn("flex flex-col gap-3 p-5", busy && "opacity-70")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold">{r.name}</h3>
          <a
            href={`mailto:${r.email}?subject=${encodeURIComponent(subjects[r.lang] ?? subjects.fr)}`}
            className="text-[13px] font-semibold text-clay"
          >
            {r.email}
          </a>
        </div>
        <div className="flex items-center gap-2">
          <KindBadge r={r} />
          <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-bold uppercase text-stone" title="Langue du visiteur">
            {r.lang}
          </span>
          <RequestStatusBadge status={r.status} />
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
        {!question && (
          <>
            <dt className="text-stone">Dates</dt>
            <dd>{r.arrival && r.departure ? formatPeriodShort(r.arrival, r.departure) : r.dates || "—"}</dd>
            <dt className="text-stone">Voyageurs</dt>
            <dd>{guestsLabel(r)}</dd>
            {r.arrival && r.departure && (
              <>
                <dt className="text-stone">Loyer</dt>
                <dd>
                  <RentField key={`${r.rent}-${r.quote?.total}`} r={r} onChange={onChange} />
                </dd>
              </>
            )}
            {r.phone && (
              <>
                <dt className="text-stone">Téléphone</dt>
                <dd>
                  <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="text-clay">
                    {r.phone}
                  </a>
                </dd>
              </>
            )}
            {r.address && (
              <>
                <dt className="text-stone">Adresse</dt>
                <dd className="whitespace-pre-line">{r.address}</dd>
              </>
            )}
            {r.options && (
              <>
                <dt className="text-stone">Options</dt>
                <dd>{r.options.length ? r.options.map((o) => optionLabels[o] ?? o).join(", ") : "aucune"}</dd>
              </>
            )}
          </>
        )}
        <dt className="text-stone">Reçue</dt>
        <dd>{formatRelative(r.createdAt)}</dd>
      </dl>
      {r.message && <p className="whitespace-pre-line rounded-xl bg-sand px-3.5 py-3 text-[13px] text-ink-soft">{r.message}</p>}
      <label className="flex flex-col gap-1 text-[12px] uppercase tracking-[0.5px] text-stone">
        Note interne
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={(e) => {
            const toStatusButton = (e.relatedTarget as HTMLElement | null)?.dataset.status;
            if (note !== savedNote && !toStatusButton) update(r.status);
          }}
          placeholder="Ex. rappelé le 12/03, attend la confirmation de la famille…"
          className="rounded-xl border border-line-strong bg-cream px-3 py-2 text-[13px] normal-case tracking-normal text-ink outline-none focus-visible:border-sage-dark"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {r.status !== "repondue" && (
          <button
            type="button"
            disabled={busy}
            data-status="repondue"
            onClick={() => update("repondue")}
            className={cn(btn, "border-line-strong text-umber hover:text-ink")}
          >
            Marquer répondue
          </button>
        )}
        {r.status !== "confirmee" && !question && (
          <button
            type="button"
            disabled={busy}
            data-status="confirmee"
            onClick={() => update("confirmee")}
            className={cn(btn, "border-sage-dark bg-sage-dark text-cream hover:bg-moss")}
          >
            Confirmer le séjour
          </button>
        )}
        {r.status !== "refusee" && (
          <button
            type="button"
            disabled={busy}
            data-status="refusee"
            onClick={() => update("refusee")}
            className={cn(btn, "border-line-strong text-umber hover:text-ink")}
          >
            Refuser
          </button>
        )}
        {r.status !== "nouvelle" && (
          <button
            type="button"
            disabled={busy}
            data-status="nouvelle"
            onClick={() => update("nouvelle")}
            className={cn(btn, "border-transparent text-stone hover:text-ink")}
          >
            Rouvrir
          </button>
        )}
        {!question && r.arrival && r.departure && (
          <>
            <a
              href={`/api/admin/requests/${r.id}/contract`}
              download
              className={cn(btn, "border-line-strong text-umber hover:text-ink")}
              title={`Contrat Word pré-rempli avec cette demande (loyer, acompte et solde compris), en ${LANG_NAMES[guestLang]}, la langue du visiteur : relisez-le, puis envoyez-le au visiteur.`}
            >
              Contrat pré-rempli{guestLang !== "fr" && ` (${guestLang.toUpperCase()})`}
            </a>
            {guestLang !== "fr" && (
              <a
                href={`/api/admin/requests/${r.id}/contract?lang=fr`}
                download
                className={cn(btn, "border-transparent text-stone hover:text-ink")}
                title="Le même contrat en français, pour le relire."
              >
                Version FR
              </a>
            )}
          </>
        )}
        <button
          type="button"
          onClick={remove}
          className="ml-auto text-clay hover:text-[#8A3B22]"
          title="Supprimer"
          aria-label={`Supprimer la demande de ${r.name}`}
        >
          <Icon name="trash" size={16} strokeWidth={2} />
        </button>
      </div>
    </AdminCard>
  );
}

export function AdminRequests() {
  const [filter, setFilter] = useState<Filter>("all");
  const [requests, setRequests] = useState<BookingRequest[] | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests(await api.get<BookingRequest[]>(`/api/admin/requests${filter === "all" ? "" : `?status=${filter}`}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [filter]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PillTabs label="Filtrer les demandes" items={filters} value={filter} onChange={setFilter} className="mb-6" />
      <p className="mb-6 text-[13px] text-stone">
        Confirmer un séjour bloque automatiquement ses dates dans le calendrier public. Le visiteur reçoit un accusé de réception dès
        l'envoi de sa demande (si l'envoi d'e-mails est configuré). « Contrat pré-rempli » télécharge le contrat de location (Word) avec les
        coordonnées, les dates, les voyageurs, les options et le loyer de la demande. Le loyer vient de la grille par saison (page Tarifs) ;
        « Modifier » permet d'écrire un tarif convenu avec le visiteur. Le contrat est rédigé dans la langue du site utilisée par le
        visiteur (anglais ou allemand s'il n'a pas écrit en français) ; « Version FR » donne le même contrat en français. Il est aussi joint
        à l'e-mail de nouvelle demande. Un contrat vierge est disponible aux tarifs actuels :{" "}
        <a href="/api/admin/contract" download className="font-semibold text-clay">
          français
        </a>
        ,{" "}
        <a href="/api/admin/contract?lang=en" download className="font-semibold text-clay">
          anglais
        </a>{" "}
        ou{" "}
        <a href="/api/admin/contract?lang=de" download className="font-semibold text-clay">
          allemand
        </a>
        .
      </p>
      {requests?.length === 0 && <AdminCard className="p-6 text-[13.5px] text-stone">Aucune demande dans cette catégorie.</AdminCard>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(380px,100%),1fr))] gap-5">
        {requests?.map((r) => (
          <RequestCard key={`${r.id}-${r.status}`} r={r} onChange={load} />
        ))}
      </div>
    </>
  );
}
