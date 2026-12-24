import type { StatusKind } from "@/lib/site-identity";
/**
 * Requirements for the browser document preview, shared with its surface facts.
 * Separate Abbey applications have their own source and acceptance boundaries.
 */
export const abbeyRequirements = ["A browser for this preview"] as const;

/**
 * `status` is the claim-discipline status of each journey (data only, not
 * rendered here). `src/lib/mlai/surfaces.content.test.ts` requires the surface
 * rows that link a journey to carry the same status.
 */
export const productJourneys = [
  {
    slug: "abbey-app",
    name: "Abbey AI",
    purpose:
      "An AI chat app for iPhone, iPad and Mac, with three personas, memories you choose, and things you can make and use.",
    availability: "Open TestFlight beta",
    status: "development" as StatusKind,
    prerequisites:
      "An iPhone, iPad or Mac on version 27 of its system, and Apple's TestFlight app. The default model needs Apple Intelligence.",
    limitation:
      "An early beta. iCloud sync may not work yet, so export anything you want to keep. The public release is planned for the first week of January 2027.",
    setupHref: "/abbey-app",
    setupLabel: "About the app",
    researchSlugs: [],
  },
  {
    slug: "abi",
    name: "ABI",
    purpose:
      "Explore deterministic persona routing, template completion, and source-defined tools.",
    availability: "Local developer framework",
    status: "current" as StatusKind,
    prerequisites:
      "A source checkout, nightly Rust and the sibling workspaces required by the ABI README.",
    limitation:
      "Local deterministic routing and template completion do not establish foundation-model quality. External providers need separate configuration.",
    setupHref: "/docs/getting-started",
    setupLabel: "Setup documentation",
    researchSlugs: ["ai-overview", "mcp-overview", "sea-overview"],
  },
  {
    slug: "abbey",
    name: "Abbey",
    purpose:
      "Explore a browser document workspace and its optional configured server model-request path.",
    availability: "Browser document preview",
    status: "current" as StatusKind,
    prerequisites:
      "A browser. A configured server and model provider are required for model requests; the static preview cannot call a model.",
    limitation:
      "Documents are stored in this browser's localStorage. This preview does not establish setup or acceptance for a separate Abbey app.",
    setupHref: "/workspace",
    setupLabel: "Setup documentation",
    researchSlugs: ["ai-overview", "tui-overview"],
  },
  {
    slug: "wdbx",
    name: "WDBX",
    purpose: "Store durable records and retrieve vectors with inspectable provenance.",
    availability: "Implemented Rust components for local integration",
    status: "current" as StatusKind,
    prerequisites:
      "Read the WDBX source README and prepare its Rust workspace before integrating persistence or retrieval.",
    limitation:
      "Storage integrity does not prove the truth of stored statements. The reference cluster protocol does not establish production multi-host operation or sharding.",
    setupHref: "/wdbx",
    setupLabel: "Setup documentation",
    researchSlugs: [
      "wdbx-overview",
      "wdbx-weighted-backtrace-memory-store",
      "wdbx-graph-weights-traceable-retrieval",
      "sea-overview",
    ],
  },
  {
    slug: "quasar",
    name: "Quasar",
    purpose: "Generate a Next.js website and preview it on your own machine.",
    availability: "Experimental local website builder with a browser client",
    status: "experimental" as StatusKind,
    prerequisites:
      "Bun 1.4, this repository's Quasar sidecar, service-side Anthropic credentials, and a browser paired to the separately running service.",
    limitation:
      "The service defaults to loopback and requires pairing for API operations. Generated project code runs as the operator. Live provider generation remains unverified; remote exposure requires operator-managed HTTPS and network opt-in.",
    setupHref: "/quesar",
    setupLabel: "Setup documentation",
    researchSlugs: ["mcp-overview"],
  },
  {
    slug: "darkmind",
    name: "DarkMind",
    purpose:
      "Train and serve AI models on your own computer, from open base models and your own examples.",
    availability: "Private development; no public download",
    status: "development" as StatusKind,
    prerequisites:
      "It runs on a Mac with Apple silicon, or on Linux. The source isn't public yet, so contact MLAI to talk about using it.",
    limitation:
      "Of its text models, only Qwen3 0.6B has been trained for real so far. NVIDIA GPUs and rented machines are untested, and Linux has only been checked on an ARM processor. None of the Abbey and Aviva add-ons trained with it has been approved for use.",
    setupHref: "/contact",
    setupLabel: "Ask about DarkMind",
    researchSlugs: [],
  },
] as const;

type ProductSlug = (typeof productJourneys)[number]["slug"];
function journeyFor<S extends ProductSlug>(slug: S) {
  type Journey = Extract<(typeof productJourneys)[number], { slug: S }>;
  return productJourneys.find((item): item is Journey => item.slug === slug) as Journey;
}
const abbeyJourney = journeyFor("abbey");
const quasarJourney = journeyFor("quasar");

export const startJourneys = [
  {
    id: "abbey-app",
    title: "Try the Abbey AI beta",
    description:
      "Install the app on your iPhone, iPad or Mac through TestFlight. It's an early beta, so export anything you want to keep.",
    availability: "Open TestFlight beta",
    prerequisites: journeyFor("abbey-app").prerequisites,
    href: "/abbey-app",
    label: "See the app",
  },
  {
    id: "research",
    title: "Explore the research",
    description:
      "Read practical summaries, then inspect citations, attachments and implementation limits.",
    availability: "Public reading",
    prerequisites: "A browser; no account or local setup required.",
    href: "/research",
    label: "Browse research",
  },
  {
    id: "abbey",
    title: "Explore Abbey's workspace",
    description:
      "Try the browser document loop. Model requests use a separate configured server path; documents are stored in this browser's localStorage.",
    availability: "Browser document preview",
    prerequisites: abbeyJourney.prerequisites,
    href: "/workspace",
    label: "Open browser workspace",
  },
  {
    id: "mobile",
    title: "Explore the mobile companion",
    description:
      "Try the browser vault preview. This page stores notes in localStorage. The separate Capacitor CloudKit plugin exposes availability and account-status checks; signed-device sync remains unverified.",
    availability: "Browser vault preview; partial native shell source",
    status: "partial" as StatusKind,
    prerequisites:
      "A browser for the preview. Native shell work requires the separate native package and platform tooling; the copied native projects are not built or synced in the source receipt.",
    href: "/mobile",
    label: "Open the web vault",
  },
  {
    id: "quasar",
    title: "Build a site with Quasar",
    description: quasarJourney.purpose + " " + quasarJourney.limitation,
    availability: quasarJourney.availability,
    prerequisites: quasarJourney.prerequisites,
    href: "/quesar",
    label: "Open Quasar studio",
  },
] as const;
