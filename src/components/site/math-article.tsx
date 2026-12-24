import type { ReactNode } from "react";
import { BlockMath } from "@/components/math/math";
import { ArticleBody, type ArticleSection } from "./article";

/** `ArticleBody` with its equations set by KaTeX; kept apart so other articles do not load it. */
export function MathArticleBody({
  sections,
  children,
}: {
  sections: readonly ArticleSection[];
  children?: ReactNode;
}) {
  return (
    <ArticleBody sections={sections} math={BlockMath}>
      {children}
    </ArticleBody>
  );
}
