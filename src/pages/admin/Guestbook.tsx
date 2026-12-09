import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ExternalLink, GripVertical, Trash2 } from "lucide-react";
import { AdminCard, Icon } from "@/components/admin/admin-ui";
import { useConfirm } from "@/components/admin/confirm-dialog";
import { useSiteData } from "@/providers/site-data-provider";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,image/webp";

/** Admin › Livre d'or: the scanned pages of the guestbook, in reading order. */
export function AdminGuestbook() {
  const { refresh } = useSiteData();
  const confirm = useConfirm();
  const [pages, setPages] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dropFiles, setDropFiles] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .get<string[]>("/api/admin/guestbook")
      .then(setPages)
      .catch((e) => toast.error((e as Error).message));
  }, []);

  const done = async (next: string[], message: string) => {
    setPages(next);
    toast.success(message);
    await refresh();
  };

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => ACCEPT.split(",").includes(f.type));
    if (!list.length) return toast.error("Formats acceptés : JPG, PNG ou WebP.");
    const tooBig = list.find((f) => f.size > 25 * 1024 * 1024);
    if (tooBig) return toast.error(`« ${tooBig.name} » dépasse 25 Mo.`);
    const form = new FormData();
    list.forEach((f) => form.append("files", f));
    setUploading(true);
    try {
      const next = await api.post<string[]>("/api/admin/guestbook", form);
      await done(next, `${list.length} page${list.length > 1 ? "s ajoutées" : " ajoutée"} à la fin du livre d'or.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const reorder = async (from: number, to: number) => {
    if (!pages || from === to || to < 0 || to >= pages.length) return;
    const next = [...pages];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const previous = pages;
    setPages(next); // shown at once, put back if the server refuses
    setBusy(true);
    try {
      await api.put("/api/admin/guestbook", { pages: next });
      await refresh();
    } catch (e) {
      setPages(previous);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (url: string, index: number) => {
    const ok = await confirm({
      title: `Retirer la page ${index + 1} ?`,
      message: "Elle disparaît du livre d'or du site. Les pages suivantes remontent d'un cran.",
      confirmLabel: "Retirer",
      danger: true,
    });
    if (!ok) return;
    try {
      const next = await api.post<string[]>("/api/admin/guestbook/remove", { url });
      await done(next, `Page ${index + 1} retirée du livre d'or.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const isFileDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  return (
    <>
      <p className="mb-6 max-w-[760px] text-[13.5px] text-stone">
        Les pages du livre d'or, dans l'ordre où on les feuillette sur le site. Glissez une page pour la déplacer (ou utilisez les flèches)
        : l'ordre est enregistré aussitôt. La première page s'affiche en face de la page de titre.{" "}
        <a href="/livre-d-or" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-clay">
          Voir le livre d'or <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </p>

      <div
        onDragOver={(e) => {
          if (!isFileDrag(e)) return;
          e.preventDefault();
          setDropFiles(true);
        }}
        onDragLeave={() => setDropFiles(false)}
        onDrop={(e) => {
          if (!isFileDrag(e)) return;
          e.preventDefault();
          setDropFiles(false);
          upload(e.dataTransfer.files);
        }}
        className={cn(
          "mb-7 rounded-2xl border-2 border-dashed bg-cream p-8 text-center transition-colors",
          dropFiles ? "border-sage-dark bg-moss-light/40" : "border-khaki",
        )}
      >
        <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="mx-auto flex flex-col items-center">
          <Icon name="upload" size={30} className="mb-2.5 text-sage" />
          <span className="mb-1 text-sm font-semibold text-ink">
            {uploading ? "Envoi en cours…" : "Glissez des pages scannées ou photographiées ici, ou cliquez pour parcourir"}
          </span>
          <span className="text-[13px] text-stone">
            JPG, PNG ou WebP, 25 Mo maximum. Elles s'ajoutent à la fin du livre, dans l'ordre choisi ; une page en portrait rend mieux.
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {pages?.length === 0 && (
        <AdminCard className="p-6 text-[13.5px] text-stone">
          Le livre d'or est vide : le lien du pied de page et la bannière de la page Avis sont masqués tant qu'aucune page n'est ajoutée.
        </AdminCard>
      )}

      <ol className={cn("grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4", busy && "opacity-80")}>
        {pages?.map((url, i) => (
          <li
            key={url}
            draggable
            onDragStart={(e) => {
              setDragged(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              if (dragged === null) return;
              e.preventDefault();
              setOver(i);
            }}
            onDragLeave={() => setOver((o) => (o === i ? null : o))}
            onDrop={(e) => {
              if (dragged === null) return;
              e.preventDefault();
              reorder(dragged, i);
              setDragged(null);
              setOver(null);
            }}
            onDragEnd={() => {
              setDragged(null);
              setOver(null);
            }}
            className={cn(
              "group relative flex cursor-grab flex-col overflow-hidden rounded-xl border bg-cream transition-[border-color,box-shadow,opacity] active:cursor-grabbing",
              over === i && dragged !== i ? "border-clay shadow-[0_0_0_3px_rgba(190,106,69,0.25)]" : "border-line-strong",
              dragged === i && "opacity-40",
            )}
          >
            <div className="flex aspect-[5/7] items-center justify-center bg-[#f3ecdd] p-2">
              <img
                src={url}
                alt={`Page ${i + 1}`}
                loading="lazy"
                draggable={false}
                className="max-h-full max-w-full object-contain mix-blend-multiply"
              />
            </div>
            <div className="flex items-center gap-1 border-t border-line px-2 py-1.5 text-[12.5px]">
              <GripVertical className="size-4 text-stone" aria-hidden="true" />
              <span className="font-semibold tabular-nums text-ink">{i + 1}</span>
              <button
                type="button"
                onClick={() => reorder(i, i - 1)}
                disabled={i === 0 || busy}
                className="ml-auto rounded-full p-1 text-umber hover:bg-line hover:text-ink disabled:opacity-30"
                aria-label={`Avancer la page ${i + 1}`}
                title="Avancer d'une page"
              >
                <ArrowLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => reorder(i, i + 1)}
                disabled={i === pages.length - 1 || busy}
                className="rounded-full p-1 text-umber hover:bg-line hover:text-ink disabled:opacity-30"
                aria-label={`Reculer la page ${i + 1}`}
                title="Reculer d'une page"
              >
                <ArrowRight className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => remove(url, i)}
                className="rounded-full p-1 text-clay hover:bg-line hover:text-[#8A3B22]"
                aria-label={`Retirer la page ${i + 1}`}
                title="Retirer cette page"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
