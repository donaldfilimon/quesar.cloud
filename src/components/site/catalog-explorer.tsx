"use client";

import { type FormEvent, useDeferredValue, useState } from "react";
import { SearchIcon } from "lucide-react";
import { scoreMessage } from "@/components/apps/persona-score";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { catalogHits, type CatalogHit } from "@/lib/catalog-search";
import { Link } from "@/framework/router";

type Search = { text: string; hits: CatalogHit[]; score: string };

/**
 * Lexical search over the on-site architecture catalog, with local persona scoring.
 * No model call, so it works on the static site.
 */
export function CatalogExplorer() {
  const [prompt, setPrompt] = useState("What does WDBX implement in this repository?");
  const deferred = useDeferredValue(prompt);
  const [search, setSearch] = useState<Search | null>(null);
  const hits = (search?.hits ?? catalogHits(deferred, 3)).filter((hit) => hit.score > 0);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    const { alpha } = scoreMessage(text);
    const persona = alpha > 0.55 ? "abbey" : alpha < 0.35 ? "aviva" : "abi";
    setSearch({
      text,
      hits: catalogHits(text, 4),
      score: `Local persona score α=${alpha.toFixed(2)} (${persona}).`,
    });
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
      <Card>
        <form onSubmit={onSubmit} className="contents">
          <CardContent>
            <Field>
              <FieldLabel htmlFor="catalog-prompt">Explore the catalog</FieldLabel>
              <Textarea
                id="catalog-prompt"
                className="min-h-28 text-base"
                value={prompt}
                maxLength={400}
                aria-describedby="catalog-prompt-hint"
                onChange={(event) => {
                  setPrompt(event.target.value);
                  setSearch(null);
                }}
              />
              <FieldDescription id="catalog-prompt-hint">
                Lexical retrieval over architecture nodes. Sign in for the streaming desk.
              </FieldDescription>
            </Field>
          </CardContent>
          <CardFooter className="flex-wrap justify-between gap-3">
            <Button type="submit" disabled={!prompt.trim()}>
              <SearchIcon data-icon="inline-start" />
              Search locally
            </Button>
            <Button asChild variant="ghost">
              <Link to="/dashboard">Open the signed-in desk</Link>
            </Button>
          </CardFooter>
        </form>
      </Card>

      <div className="flex min-w-0 flex-col gap-4">
        <div role="status" className="flex flex-col gap-1">
          <p className="font-medium">
            {search ? `Matches for “${search.text}”` : "Live preview matches"}
          </p>
          <p className="text-sm text-muted-foreground">
            {search
              ? search.score
              : "Ask the on-site architecture catalog. This explorer stays local — no model call."}
          </p>
        </div>
        {hits.length ? (
          <ul className="divide-y border-y">
            {hits.map((hit) => (
              <li key={hit.id} className="flex flex-col gap-1 py-4">
                <Link
                  to="/architecture"
                  search={{ node: hit.id }}
                  className="w-fit font-medium text-link underline-offset-4 hover:underline"
                >
                  {hit.title}
                </Link>
                <p className="line-clamp-3 text-sm text-muted-foreground">{hit.excerpt}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-y py-4 text-sm text-muted-foreground">
            Nothing in the on-site catalog matched that wording.
          </p>
        )}
      </div>
    </div>
  );
}
