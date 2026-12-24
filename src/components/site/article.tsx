import type { ReactNode } from "react";
import { LinkItem } from "./catalog";
import { CodeBlock } from "./lab";
import { headingId } from "@/lib/utils";

export type ArticleSection = {
  heading?: string;
  paragraphs?: string[];
  list?: string[];
  math?: string[];
  code?: { lang?: string; file?: string; code: string }[];
  note?: string;
};

function PlainMath({ tex }: { tex: string }) {
  return (
    <pre
      tabIndex={0}
      className="overflow-x-auto rounded-xl bg-muted p-4 font-mono text-sm leading-7"
    >
      {tex}
    </pre>
  );
}

/** Long-form text at reading measure. `math` draws equations; without it the TeX source shows. */
export function ArticleBody({
  sections,
  math: Math = PlainMath,
  children,
}: {
  sections: readonly ArticleSection[];
  math?: (props: { tex: string }) => ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-12">
      {sections.map((section, index) => (
        <article key={`${section.heading ?? "block"}-${index}`} className="flex flex-col gap-5">
          {section.heading ? (
            <h2 id={headingId(section.heading)} className="scroll-mt-20 text-2xl">
              {section.heading}
            </h2>
          ) : null}
          {section.paragraphs?.map((p) => (
            <p key={p.slice(0, 48)} className="max-w-[68ch] leading-7">
              {p}
            </p>
          ))}
          {section.list?.length ? (
            <ul className="flex max-w-[68ch] list-disc flex-col gap-2 pl-5 marker:text-input">
              {section.list.map((item) => (
                <li key={item} className="pl-1 leading-7">
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
          {section.math?.length ? (
            <div className="flex flex-col gap-3">
              {section.math.map((tex) => (
                <Math key={tex} tex={tex} />
              ))}
            </div>
          ) : null}
          {section.code?.map((block, i) => (
            <CodeBlock
              key={`${block.file ?? block.lang ?? "code"}-${i}`}
              code={block.code}
              label={block.file ?? block.lang ?? "source"}
            />
          ))}
          {section.note ? (
            <p role="note" className="max-w-[68ch] rounded-xl bg-muted px-5 py-4 leading-7">
              {section.note}
            </p>
          ) : null}
        </article>
      ))}
      {children}
    </div>
  );
}

export function SourceChips({
  sources,
}: {
  sources: readonly { title: string; url: string; scope?: string }[];
}) {
  if (!sources.length) return null;
  return (
    <ul className="flex flex-col gap-3">
      {sources.map((source) => (
        <li key={source.title}>
          <LinkItem to={source.url} title={source.title} body={source.scope} />
        </li>
      ))}
    </ul>
  );
}
