import { Command as CommandPrimitive } from "cmdk";
import { Search as SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  destinationKey,
  rankHits,
  searchCategories,
  type SearchCategory,
  type SearchHit,
} from "@/lib/site-search";

export function SearchPanel({
  catalog,
  query,
  setQuery,
  onSelect,
}: {
  catalog: SearchHit[];
  query: string;
  setQuery: (value: string) => void;
  onSelect: (hit: SearchHit) => void;
}) {
  const [category, setCategory] = useState<SearchCategory>("all");
  const hits = useMemo(() => rankHits(catalog, query, category), [catalog, query, category]);
  return (
    <Command shouldFilter={false} className="p-0">
      <div className="flex items-center gap-2 border-b pr-2 pl-4">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <CommandPrimitive.Input
          autoFocus
          aria-label="Search pages, products, and public repositories"
          value={query}
          onValueChange={setQuery}
          placeholder="Search the site"
          className="h-12 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        <NativeSelect
          size="sm"
          aria-label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value as SearchCategory)}
          className="shrink-0"
        >
          {searchCategories.map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <CommandList className="max-h-[min(24rem,50dvh)] p-1">
        <CommandEmpty>No pages match that query.</CommandEmpty>
        {hits.map((hit) => (
          <CommandItem
            key={destinationKey(hit)}
            value={destinationKey(hit)}
            onSelect={() => onSelect(hit)}
            className="cursor-pointer items-start justify-between gap-4 px-3 py-2.5 [&>svg]:hidden"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{hit.title}</span>
              <span className="line-clamp-1 text-muted-foreground">{hit.body}</span>
            </span>
            <span className="shrink-0 text-xs leading-5 text-muted-foreground">{hit.group}</span>
          </CommandItem>
        ))}
      </CommandList>
      {hits.length === 0 ? (
        <Button
          type="button"
          variant="outline"
          className="mx-auto mb-6"
          onClick={() => {
            setCategory("all");
            setQuery("");
          }}
        >
          Clear filters
        </Button>
      ) : null}
    </Command>
  );
}
