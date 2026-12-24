import type { ReactNode } from "react";
import { Link } from "@/framework/router";
import { DownloadIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { research } from "@/lib/mlai/categories/research";
import { docsHub } from "@/lib/mlai/pages";
import { CopyGrid, NamedGrid } from "./catalog";
import { Callout, CodeBlock, SpecList, StepList } from "./lab";
import type { StatusKind } from "@/lib/site-identity";
import { StatusBadge } from "./status-badge";
import { headingId } from "@/lib/utils";
import {
  DOCS_HUB_ANCHORS,
  DOCS_HUB_SECTIONS,
  docsHubSection,
  type DocsHubSection,
} from "./docs-hub-anchors";

/**
 * The reference half of mlai's `src/views/Docs.tsx` hub: capabilities, runtime
 * build and module map, routing signals, WDBX downloads, MCP tools, site
 * configuration and the API surfaces. The articles in `docs.ts` carry the
 * narrative; this is the material they did not.
 *
 * Each section belongs to one article (`DOCS_HUB_SECTIONS`, keyed by doc
 * slug). `DocsHub` renders them all on /docs under `ref-<slug>` anchors,
 * because the article cards on that page already use the bare slugs;
 * `DocReference` renders one below its article on /docs/<slug>.
 */

type Placement = "hub" | "article";

function RefSection({
  section,
  placement,
  children,
}: {
  section: DocsHubSection;
  placement: Placement;
  children: ReactNode;
}) {
  const id = placement === "hub" ? `ref-${section.slug}` : headingId(section.title);
  const Heading = placement === "hub" ? "h3" : "h2";
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mt-14 flex scroll-mt-20 flex-col gap-6"
    >
      <div className="flex flex-col gap-3">
        <Heading id={`${id}-title`} className="text-2xl">
          {section.title}
        </Heading>
        <p className="max-w-[68ch] text-muted-foreground">{section.lede}</p>
      </div>
      {children}
    </section>
  );
}

function PaperLink({ to, children }: { to: string; children: string }) {
  return (
    <Button asChild variant="link" className="h-auto self-start px-0 whitespace-normal text-link">
      <Link to={to}>{children}</Link>
    </Button>
  );
}

/** Titled notes in the article column: a term and its explanation, one under the other. */
function PlainList({
  items,
}: {
  items: readonly { title: string; body: string; status?: StatusKind }[];
}) {
  return (
    <dl className="divide-y border-y">
      {items.map((item) => (
        <div key={item.title} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[2fr_3fr]">
          <dt className="flex flex-wrap items-center gap-2 self-start font-medium">
            {item.title}
            {item.status ? <StatusBadge status={item.status} /> : null}
          </dt>
          <dd className="text-muted-foreground">{item.body}</dd>
        </div>
      ))}
    </dl>
  );
}

function DownloadItem({
  href,
  title,
  kind,
  children,
}: {
  href: string;
  title: string;
  kind?: string;
  children: ReactNode;
}) {
  return (
    <Item asChild variant="outline" className="flex-nowrap">
      <a href={href} download>
        <ItemContent className="self-start">
          <ItemTitle className="line-clamp-none">{title}</ItemTitle>
          <ItemDescription className="line-clamp-none">{children}</ItemDescription>
        </ItemContent>
        <ItemActions className="self-start text-sm text-muted-foreground">
          {kind}
          <DownloadIcon className="size-4" aria-hidden="true" />
        </ItemActions>
      </a>
    </Item>
  );
}

function RuntimeReference({ placement }: { placement: Placement }) {
  const Sub = placement === "hub" ? "h4" : "h3";
  return (
    <>
      <CodeBlock code={docsHub.runtimeCommands} label="donaldfilimon/abi" />
      <SpecList rows={docsHub.runtimeSpec} />
      <NamedGrid items={docsHub.moduleMap} />
      <Sub className="mt-4 text-lg font-semibold">Design decisions</Sub>
      <PlainList items={docsHub.designDecisions} />
    </>
  );
}

function PersonasReference({ placement }: { placement: Placement }) {
  const Sub = placement === "hub" ? "h4" : "h3";
  return (
    <>
      <PlainList items={docsHub.routingSignals} />
      <Callout label="Authority boundary">
        A persona name is not an authorization mechanism. Execution and admission controls enforce
        their own policy checks independently of the selected profile.
      </Callout>
      <Sub className="mt-4 text-lg font-semibold">Abbey's voice</Sub>
      <p className="max-w-[68ch] text-muted-foreground">
        Abbey is the profile you hear most in explanation and review, so her voice sets the tone for
        the framework: Intelligence Without Limits, gated by policy. She says what she knows and
        what she doesn't, and will not claim unlimited or AGI capability, unverified benchmarks, or
        Quesar as a bot feature.
      </p>
      <blockquote className="max-w-2xl text-xl font-medium">
        “Care first. Clarity always. Competence throughout.”
      </blockquote>
      <PlainList items={docsHub.abbeyPrinciples} />
      <PaperLink to="/research/policy-locked-tool-use-multi-agent">
        Read the paper: policy-locked tool use
      </PaperLink>
    </>
  );
}

function WdbxReference() {
  return (
    <>
      <PlainList items={docsHub.wdbxCapabilities} />
      <Callout label="Fail closed">
        The Rust workspace links WDBX directly. Storage, authentication, and admission failures must
        be explicit; legacy disabled-feature flags are not the current runtime boundary.
      </Callout>
      <PaperLink to="/research/wdbx-weighted-backtrace-memory-store">
        Read the paper: WDBX weighted-backtrace store
      </PaperLink>
    </>
  );
}

function WdbxV2Reference() {
  const attachments = research.publications.flatMap((publication) => publication.attachments);
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {docsHub.wdbxV2Docs.map((doc) => (
          <li key={doc.file} className="flex">
            <DownloadItem href={`/docs/wdbx/${doc.file}`} title={doc.label} kind=".md">
              {doc.body}
            </DownloadItem>
          </li>
        ))}
        {attachments.map((attachment) => (
          <li key={attachment.url} className="flex">
            <DownloadItem href={attachment.url} title={`${attachment.title} (PDF)`}>
              {attachment.edition === "historical" ? "Historical edition" : "Current edition"} ·{" "}
              {attachment.date}
            </DownloadItem>
          </li>
        ))}
      </ul>
      <PaperLink to="/blog/wdbx-v2-release">Read the release note: WDBX V2</PaperLink>
    </>
  );
}

function McpReference({ placement }: { placement: Placement }) {
  const Sub = placement === "hub" ? "h4" : "h3";
  return (
    <>
      <SpecList rows={docsHub.mcpSpec} />
      <Sub className="mt-4 text-lg font-semibold">Tools</Sub>
      <NamedGrid items={docsHub.mcpTools} />
    </>
  );
}

function DeploymentReference() {
  return <StepList steps={docsHub.deploymentSteps} />;
}

function ApiReference() {
  return (
    <ul className="divide-y border-y">
      {docsHub.apiSurfaces.map((item) => (
        <li key={item.name} className="flex flex-col gap-1.5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-sm font-medium break-words">{item.name}</p>
            <StatusBadge status={item.status} />
          </div>
          <p className="text-sm text-muted-foreground">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}

const REFERENCE_BODY: Record<
  DocsHubSection["slug"],
  (props: { placement: Placement }) => ReactNode
> = {
  runtime: RuntimeReference,
  personas: PersonasReference,
  wdbx: WdbxReference,
  "wdbx-v2": WdbxV2Reference,
  mcp: McpReference,
  deployment: DeploymentReference,
  api: ApiReference,
};

function Reference({ section, placement }: { section: DocsHubSection; placement: Placement }) {
  const Body = REFERENCE_BODY[section.slug];
  return (
    <RefSection section={section} placement={placement}>
      <Body placement={placement} />
    </RefSection>
  );
}

/** The reference section belonging to one article, or nothing if it has none. */
export function DocReference({ slug }: { slug: string }) {
  const section = docsHubSection(slug);
  return section ? <Reference section={section} placement="article" /> : null;
}

export function DocsHub() {
  return (
    <div>
      <h2 id="reference" className="scroll-mt-20 text-3xl">
        {docsHub.title}
      </h2>
      <p className="mt-4 max-w-[68ch] text-muted-foreground">{docsHub.lede}</p>
      <nav aria-label="Reference sections" className="mt-6 flex flex-wrap gap-2">
        {DOCS_HUB_ANCHORS.map((anchor) => (
          <Badge key={anchor.id} asChild variant="outline" className="h-8 px-3 text-sm">
            <a href={`#${anchor.id}`}>{anchor.label}</a>
          </Badge>
        ))}
      </nav>
      <div className="mt-10">
        <CopyGrid items={docsHub.capabilities} />
      </div>
      {DOCS_HUB_SECTIONS.map((section) => (
        <Reference key={section.slug} section={section} placement="hub" />
      ))}
    </div>
  );
}
