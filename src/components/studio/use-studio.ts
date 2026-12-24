import { useCallback, useEffect, useState } from "react";
import { unexpected } from "@/components/console/format";
import {
  deleteStudio,
  listStudio,
  readStudio,
  saveStudio,
  stepStudio,
  type DocumentSummary,
  type StudioDocument,
} from "@/lib/studio";
import type { DocumentContent, DocumentKind } from "@/lib/studio/documents";
import { staticSite } from "@/lib/static-site";

/** Every studio document of the signed-in user, titles only. */
export function useStudioIndex() {
  const [items, setItems] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    if (staticSite) return;
    try {
      const result = await listStudio();
      if (result.ok) {
        setItems(result.documents);
        setError("");
      } else setError(result.message);
    } catch (cause) {
      setError(unexpected("Your studio could not be loaded right now.", cause));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request settles
    void refresh();
  }, [refresh]);
  return { items, error, refresh };
}
export type StudioIndex = ReturnType<typeof useStudioIndex>;

type Result<K extends DocumentKind> =
  { ok: true; document: StudioDocument<K> } | { ok: false; message: string };

/** One open document of a kind and its unsaved draft. The draft survives every failure. */
export function useStudioEditor<K extends DocumentKind>(
  kind: K,
  blank: DocumentContent[K],
  index: StudioIndex,
  /** Replaces the ordinary save, for a kind whose content the server writes. */
  submit?: (state: {
    saved: StudioDocument<K> | null;
    draft: DocumentContent[K];
    projectId: string | null;
  }) => Promise<Result<K>>,
) {
  const [saved, setSaved] = useState<StudioDocument<K> | null>(null);
  const [draft, setDraft] = useState<DocumentContent[K]>(blank);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(saved?.content ?? blank) ||
    projectId !== (saved?.projectId ?? null);

  const show = (document: StudioDocument<K> | null) => {
    setSaved(document);
    setDraft(document?.content ?? blank);
    setProjectId(document?.projectId ?? null);
    setError("");
  };

  async function run(request: () => Promise<Result<K>>): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const result = await request();
      if (result.ok) show(result.document);
      else setError(result.message);
      await index.refresh();
      return result.ok;
    } catch (cause) {
      setError(unexpected("That did not go through. Try again in a moment.", cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    kind,
    saved,
    draft,
    setDraft,
    projectId,
    setProjectId,
    dirty,
    busy,
    error,
    startNew: () => show(null),
    open: (id: string) =>
      run(async () => (await readStudio({ data: { kind, id } })) as unknown as Result<K>),
    save: () =>
      run(async () => {
        if (submit) return submit({ saved, draft, projectId });
        return (await saveStudio({
          data: {
            kind: kind as Exclude<K, "experiment">,
            id: saved?.id,
            head: saved?.head,
            projectId,
            content: draft,
          },
        })) as unknown as Result<K>;
      }),
    step: (direction: "undo" | "redo") =>
      saved
        ? run(
            async () =>
              (await stepStudio({
                data: { kind, id: saved.id, head: saved.head, direction },
              })) as unknown as Result<K>,
          )
        : Promise.resolve(false),
    remove: async (id: string) => {
      setBusy(true);
      setError("");
      try {
        const result = await deleteStudio({ data: { id } });
        if (!result.ok) setError(result.message);
        else if (saved?.id === id) show(null);
        await index.refresh();
      } catch (cause) {
        setError(unexpected("That document could not be deleted right now.", cause));
      } finally {
        setBusy(false);
      }
    },
  };
}
export type StudioEditor<K extends DocumentKind> = ReturnType<typeof useStudioEditor<K>>;
