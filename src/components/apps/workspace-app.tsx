import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { useHydrated } from "@/framework/router";
import { useEffect, useRef, useState } from "react";
import { FileTextIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { Confirm } from "@/components/app/confirm";
import { EmptyNote, ErrorNote } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { askPersonaFromClient } from "@/lib/ai";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { readStore, writeStore } from "@/lib/local-store";
import { cn } from "@/lib/utils";
import { staticSite } from "@/lib/static-site";
import { ServerOnlyNotice } from "@/components/site/server-only-notice";

type Doc = { id: string; title: string; body: string; updated: number };

const KEY = "mlai-abbey-workspace";
const WELCOME_BODY =
  "Abbey workspace orientation.\n\nThis page is a browser document preview: documents are stored in this browser's localStorage. A configured server can provide a separate model-request path; the static preview cannot.\n\nWrite a brief, then inspect the available interaction and setup requirements.";

export function WorkspaceApp() {
  const { user } = useCurrentUserState();
  const consent = useAiConsent();
  const requestLock = useRef(false);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [title, setTitle] = useState("Welcome");
  const [body, setBody] = useState(WELCOME_BODY);
  const [question, setQuestion] = useState("Summarize this document and name one risk.");
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState<"idle" | "asking" | "error">("idle");

  // Documents live in localStorage, which the server can't read: the server
  // render and the hydration pass show the welcome draft, then the first client
  // render after hydration loads the stored documents (or seeds the welcome
  // document) once, adjusted during render.
  const hydrated = useHydrated();
  const [loaded, setLoaded] = useState(false);
  // The welcome document used when nothing is stored yet. Created once per mount
  // (lazy initializer); it is only rendered after the load below adopts it.
  const [seed] = useState<Doc>(() => ({
    id: crypto.randomUUID(),
    title: "Welcome",
    body: WELCOME_BODY,
    updated: Date.now(),
  }));
  if (hydrated && !loaded) {
    setLoaded(true);
    const stored = readStore<Doc[]>(KEY, []);
    const first = stored[0];
    if (first) {
      setDocs(stored);
      setActive(first.id);
      setTitle(first.title);
      setBody(first.body);
    } else {
      setDocs([seed]);
      setActive(seed.id);
    }
  }

  useEffect(() => {
    // Never write before the stored documents are loaded, or the empty initial
    // list would overwrite them.
    if (loaded) writeStore(KEY, docs);
  }, [loaded, docs]);

  const current = docs.find((doc) => doc.id === active) ?? null;
  const [query, setQuery] = useState("");
  const visible = docs.filter((doc) =>
    `${doc.title} ${doc.body}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  function openDoc(doc: Doc) {
    setActive(doc.id);
    setTitle(doc.title);
    setBody(doc.body);
  }

  function createDoc() {
    const doc: Doc = { id: crypto.randomUUID(), title: "Untitled", body: "", updated: Date.now() };
    setDocs((rows) => [doc, ...rows]);
    openDoc(doc);
  }

  function removeDoc(id: string) {
    const next = docs.filter((doc) => doc.id !== id);
    setDocs(next);
    const fallback = next[0];
    if (fallback) openDoc(fallback);
    else {
      setActive(null);
      setTitle("");
      setBody("");
    }
  }

  function persist(nextTitle: string, nextBody: string) {
    if (!active) return;
    setDocs((rows) =>
      rows.map((row) =>
        row.id === active ? { ...row, title: nextTitle, body: nextBody, updated: Date.now() } : row,
      ),
    );
  }

  async function ask() {
    if (!consent.ready || requestLock.current || !question.trim() || title.length > 200) return;
    requestLock.current = true;
    setStatus("asking");
    setAnswer("");
    try {
      const result = await askPersonaFromClient({
        data: {
          persona: "abbey",
          prompt: `Document titled ${title}:\n${body.slice(0, 800)}\n\nOperator question: ${question}`,
        },
      });
      if (!result.ok) {
        setAnswer(result.message);
        await consent.refresh();
        setStatus("error");
        return;
      }
      setAnswer(result.text);
      setStatus("idle");
    } catch {
      setAnswer(
        "The request could not be completed. Your document and question are preserved; check your session and retry.",
      );
      setStatus("error");
    } finally {
      requestLock.current = false;
    }
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="overflow-hidden rounded-xl border md:grid md:min-h-[32rem] md:grid-cols-[15rem_minmax(0,1fr)]">
        <section
          aria-labelledby="workspace-documents"
          className="flex flex-col gap-3 border-b p-3 md:border-r md:border-b-0"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="workspace-documents" className="pl-1 text-sm">
              Documents
            </h2>
            <Button type="button" size="sm" variant="outline" onClick={createDoc}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New
            </Button>
          </div>
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
            />
          </InputGroup>
          <ul className="flex flex-col gap-0.5">
            {visible.map((doc) => (
              <li
                key={doc.id}
                className={cn(
                  "flex items-center rounded-lg pr-1",
                  doc.id === active ? "bg-muted" : "hover:bg-muted/60",
                )}
              >
                <button
                  type="button"
                  aria-current={doc.id === active ? "true" : undefined}
                  className="min-h-11 min-w-0 flex-1 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => openDoc(doc)}
                >
                  <span className="block truncate">{doc.title || "Untitled"}</span>
                  <span className="block text-xs text-muted-foreground">
                    {new Date(doc.updated).toLocaleDateString()}
                  </span>
                </button>
                <Confirm
                  title="Delete this document?"
                  description="It is stored only in this browser, so it cannot be restored."
                  onConfirm={() => removeDoc(doc.id)}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${doc.title || "Untitled"}`}
                  >
                    <Trash2Icon aria-hidden />
                  </Button>
                </Confirm>
              </li>
            ))}
            {visible.length === 0 ? (
              <li className="px-1 py-2 text-sm text-muted-foreground">
                {docs.length === 0 ? "No documents yet." : "No documents match."}
              </li>
            ) : null}
          </ul>
        </section>
        <div className="flex min-w-0 flex-col gap-2 p-5 sm:p-6">
          {current ? (
            <>
              <input
                aria-label="Document title"
                maxLength={200}
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  persist(event.target.value, body);
                }}
                className="w-full rounded-md bg-transparent text-2xl font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <p className="text-sm text-muted-foreground">{words} words, saved in this browser</p>
              <textarea
                aria-label="Document body"
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  persist(title, event.target.value);
                }}
                className="mt-3 min-h-72 w-full max-w-[72ch] flex-1 resize-none rounded-md bg-transparent leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </>
          ) : (
            <EmptyNote
              icon={FileTextIcon}
              title="No document open"
              action={
                <Button type="button" onClick={createDoc}>
                  New document
                </Button>
              }
            >
              Documents on this page stay in this browser.
            </EmptyNote>
          )}
        </div>
      </div>

      <aside aria-label="Assistant" className="flex flex-col gap-6">
        {staticSite ? (
          <>
            <p className="text-muted-foreground">Documents on this page stay in this browser.</p>
            <ServerOnlyNotice feature="Asking Abbey" compact />
          </>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Ask Abbey</h2>
                </CardTitle>
                <CardDescription>
                  {user
                    ? "Signed in. Live model is user-initiated and capped."
                    : "Local notes work offline. Sign in to ask Abbey."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Field data-disabled={status === "asking" || undefined}>
                  <FieldLabel htmlFor="workspace-question">Question</FieldLabel>
                  <Textarea
                    id="workspace-question"
                    aria-label="Question for Abbey"
                    disabled={status === "asking"}
                    value={question}
                    onChange={(event) => setQuestion(event.target.value.slice(0, 400))}
                    className="min-h-24"
                  />
                  <FieldDescription>
                    Ask Abbey sends this document’s title, the first 800 body characters, and your
                    question to the configured model provider. A successful exchange is stored as a
                    sealed audit before its reply is shown. Editing alone stays in this browser.
                  </FieldDescription>
                </Field>
                {title.length > 200 ? (
                  <ErrorNote>Shorten the title to 200 characters before asking.</ErrorNote>
                ) : null}
                {answer ? (
                  status === "error" ? (
                    <ErrorNote>{answer}</ErrorNote>
                  ) : (
                    <p role="status" className="border-t pt-4 leading-relaxed whitespace-pre-wrap">
                      {answer}
                    </p>
                  )
                ) : null}
              </CardContent>
              <CardFooter className="justify-end">
                <Button
                  type="button"
                  onClick={() => void ask()}
                  disabled={
                    status === "asking" || !consent.ready || !question.trim() || title.length > 200
                  }
                >
                  {status === "asking" ? <Spinner data-icon="inline-start" /> : null}
                  {status === "asking" ? "Asking…" : "Ask Abbey"}
                </Button>
              </CardFooter>
            </Card>
            <AiConsentPanel consent={consent} busy={status === "asking"} />
          </>
        )}
      </aside>
    </div>
  );
}
