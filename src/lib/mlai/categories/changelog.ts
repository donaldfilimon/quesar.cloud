import type { Changelog } from "../schemas";

/**
 * Release history. Versions are presentation-layer markers, not published
 * package versions; dates are the day the work landed on `main`.
 *
 * Rust-era entries (newest first) are sourced from the ABI and WDBX git
 * histories, `abi/CHANGELOG.md`, and this repository's `AGENTS.md` and git log.
 * The `zig` entries were ported from the mlai-vite iteration and describe the
 * superseded Zig implementation; `/changelog` shows them as an archive, as
 * `abi/CHANGELOG.md` does.
 */
export const changelog: Changelog = [
  {
    version: "v0.16.0",
    date: "2026-12-24",
    era: "rust",
    title: "Abbey AI opens for testing; DarkMind joins the products",
    items: [
      {
        cat: "added",
        text: "Abbey AI, a chat app for iPhone, iPad and Mac, has its own page, privacy policy and support page, with a link to its open TestFlight beta.",
      },
      {
        cat: "added",
        text: "DarkMind, for training and serving models on your own computer, has a product page that names what is untested.",
      },
      {
        cat: "added",
        text: "The site's server can be set to answer signed-in chats from MLAI's own DarkMind. That server isn't public: the public site is still static and makes no model calls.",
      },
    ],
  },
  {
    version: "v0.15.0",
    date: "2026-09-29",
    era: "rust",
    title: "Docs checked against their sources",
    items: [
      {
        cat: "fixed",
        text: "Every /docs article is re-checked against the ABI, WDBX and Gama READMEs and carries the date of that review.",
      },
      {
        cat: "changed",
        text: "Each article renders its own reference material (MCP tools, site surfaces, WDBX V2 downloads) from the same records as the /docs hub, so the two cannot disagree.",
      },
      {
        cat: "fixed",
        text: "The MCP article lists all twelve contract-covered tools; WDBX V2 is described as the earlier Rust project it documents, not a Zig mirror.",
      },
    ],
  },
  {
    version: "v0.14.0",
    date: "2026-09-23",
    era: "rust",
    title: "First-party sign-in; MCP over HTTP+SSE",
    items: [
      {
        cat: "changed",
        text: "quesar.cloud leaves the Grok App Builder: sandbox tooling and platform chrome removed, bun and TypeScript throughout.",
      },
      {
        cat: "added",
        text: "Sign-in is first-party Better Auth: email and password, passkeys, and Google, Apple or X when configured.",
      },
      {
        cat: "added",
        text: "abi-mcp's optional loopback listener serves persistent MCP 2024-11-05 HTTP+SSE sessions; POST /message without a session keeps the one-shot reply. Not Streamable HTTP.",
      },
    ],
  },
  {
    version: "v0.13.0",
    date: "2026-09-22",
    era: "rust",
    title: "One site for MLAI and Quesar",
    items: [
      {
        cat: "changed",
        text: "The MLAI corporate site is merged into quesar.cloud, which becomes the only MLAI and Quesar site; the old repository is archived.",
      },
      {
        cat: "added",
        text: "Chat audits and workspace tokens sealed with AES-256-GCM; account deletion purges per-user data.",
      },
      {
        cat: "added",
        text: "https://quesar.cloud serves the static build from GitHub Pages.",
      },
    ],
  },
  {
    version: "v0.12.0",
    date: "2026-09-06",
    era: "rust",
    title: "Research records pinned to source",
    items: [
      {
        cat: "added",
        text: "Research publications re-reviewed against pinned ABI and WDBX commits, each with its status, limitations and review date.",
      },
    ],
  },
  {
    version: "v0.11.0",
    date: "2026-08-22",
    era: "rust",
    title: "WDBX becomes its own substrate",
    items: [
      {
        cat: "changed",
        text: "The WDBX crates are extracted from ABI into the wdbx workspace with history preserved; the abi- crate prefix is kept deliberately and ABI builds against it as a sibling.",
      },
    ],
  },
  {
    version: "v0.10.0",
    date: "2026-07-30",
    era: "rust",
    title: "ABI rewritten in Rust",
    items: [
      {
        cat: "changed",
        text: "The ABI runtime lands as a nightly-Rust workspace; the Zig tree is torn down. ./tools/check.sh is the validation gate and ./tools/cargo.sh the pinned Cargo wrapper.",
      },
    ],
  },
  {
    version: "v0.9.0",
    date: "2026-05-14",
    era: "zig",
    title: "Zig 0.17-dev migration begins",
    items: [
      {
        cat: "changed",
        text: "Runtime migration to Zig 0.17.0-dev started: std.process.Init entry-point pattern, argsAlloc removal, allowlist-only environString.",
      },
      {
        cat: "added",
        text: "Framework spec pages published on the docs site, including the canonical Abbey–Aviva–Abi specification.",
      },
      {
        cat: "fixed",
        text: "JSON-RPC envelope generation corrected in protocol tooling — responses now always emit complete closing frames.",
      },
    ],
  },
  {
    version: "v0.8.0",
    date: "2026-04-08",
    era: "zig",
    title: "Abbey training pipeline",
    items: [
      {
        cat: "added",
        text: "Full Zig + MLX training stack: GQA transformer (LLaMA-style, 22 layers, 16Q/4KV heads), BPE tokenizer with fill-in-middle.",
      },
      {
        cat: "added",
        text: "LoRA fine-tuning, speculative decoding, sliding-window KV cache, streaming data loader, HuggingFace export, inference REPL.",
      },
      {
        cat: "changed",
        text: "AdamW with cosine-warmup learning rate schedule standardized across training configs.",
      },
      {
        cat: "fixed",
        text: "Known pending: mlx_value_and_grad hookup awaits a stable C gradient ABI in MLX ≥ 0.23.",
      },
    ],
  },
  {
    version: "v0.7.0",
    date: "2026-03-12",
    era: "zig",
    title: "Production infrastructure expansion",
    items: [
      {
        cat: "added",
        text: "Auth, middleware, and hosted-operation work moved onto the verification roadmap instead of public claims copy.",
      },
      {
        cat: "changed",
        text: "Deployment language now separates local-first implementation from future managed-service direction.",
      },
      {
        cat: "fixed",
        text: "Public collateral no longer presents security or disaster-recovery behavior without linked evidence.",
      },
    ],
  },
  {
    version: "v0.6.0",
    date: "2026-02-10",
    era: "zig",
    title: "Performance tooling & test milestone",
    items: [
      {
        cat: "perf",
        text: "SIMD CPU detection selects AVX-512 / NEON paths at startup; memory pooling and profiling hooks land in runtime/.",
      },
      {
        cat: "added",
        text: "Evidence tracking introduced for benchmarks, source links, and verification gaps.",
      },
      {
        cat: "changed",
        text: "Scheduler and allocator language now points readers back to source-backed status.",
      },
    ],
  },
  {
    version: "v0.5.0",
    date: "2026-01-08",
    era: "zig",
    title: "Zig 0.16 — the Writergate migration",
    items: [
      {
        cat: "changed",
        text: "Migrated 95 files to the vtable-based std.io.Reader / Writer interfaces; explicit buffer ownership throughout.",
      },
      {
        cat: "changed",
        text: "Standardized ArrayListUnmanaged.empty initialization and explicit allocator passing at every call site.",
      },
      {
        cat: "added",
        text: "CI toolchain pinning with a fail-fast version gate mirroring build.zig.zon.",
      },
    ],
  },
  {
    version: "v0.4.0",
    date: "2025-12-04",
    era: "zig",
    title: "WDBX verification track",
    items: [
      {
        cat: "changed",
        text: "Distributed coordination language moved from shipped-feature copy to roadmap/evidence language.",
      },
      {
        cat: "added",
        text: "Query routing remains visible in the browser demo as a miniature, not a production cluster claim.",
      },
      {
        cat: "perf",
        text: "Performance language now requires repeatable benchmark scripts before exact public numbers.",
      },
    ],
  },
  {
    version: "v0.3.0",
    date: "2025-11-06",
    era: "zig",
    title: "GPU backend matrix",
    items: [
      {
        cat: "changed",
        text: "Metal, CUDA, Vulkan, WebGPU, and FPGA are presented as targets unless implementation evidence is linked.",
      },
      { cat: "added", text: "CPU/SIMD remains the portable baseline for public-facing language." },
      {
        cat: "perf",
        text: "Transfer and kernel speedups require source-backed measurements before publication.",
      },
    ],
  },
  {
    version: "v0.2.0",
    date: "2025-10-02",
    era: "zig",
    title: "Storage engine core",
    items: [
      { cat: "added", text: "HNSW approximate nearest-neighbor index tuned for cache locality." },
      {
        cat: "added",
        text: "MVCC snapshot reads — writers never block readers; block-chained WAL for tamper-evident history.",
      },
      {
        cat: "changed",
        text: "Security language now describes verification requirements rather than unsupported guarantees.",
      },
    ],
  },
  {
    version: "v0.1.0",
    date: "2025-09-10",
    era: "zig",
    title: "Initial public release",
    items: [
      {
        cat: "added",
        text: "ABI Agent + WDBX database open-sourced under Apache-2.0 — Zig core, persona scaffolding, vector storage.",
      },
      {
        cat: "added",
        text: "Multi-provider LLM module: OpenAI, Anthropic, and local Ollama endpoints.",
      },
    ],
  },
];
