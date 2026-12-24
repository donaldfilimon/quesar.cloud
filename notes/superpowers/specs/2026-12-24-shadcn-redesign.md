# Whole-site redesign on shadcn/ui

Donald, 2026-12-24: a massive redesign, starting from the Quasar settings; the whole site on popular
React libraries so it is easier to manage; "anything based on or on top of shadcn, including prebuilt
components by Vercel, is a go"; professional, modern and sophisticated. The rest below is Claude's call.
It replaces the blueprint look of 2026-10-25.

## Direction

The interface is ink on white, or white on black. **Color is kept for things that mean something:** a
persona, a status, a chart, a link, keyboard focus. The product's own screens are the only decoration,
so the home page opens on the Abbey app itself.

- **Type:** Geist for everything, Geist Mono for code and machine values only.
- **Layout:** left-aligned, 72rem wide, large quiet spacing. Sections are separated by space, not
  by numbers, labels above headings, grids or ticks.
- **Surfaces:** a card only where the content is an object you can open or act on. Lists are lists.
- **Motion:** only in answer to an action.

## Rules for the code

- Base: Radix, style `radix-nova`. No Base UI migration: it changes every trigger and gives users nothing.
- Use the component in `src/components/ui` before writing markup. Add missing ones with
  `bunx shadcn add <name>`. Pages set layout with `className`, never color or type.
- Only shadcn's token names (`text-muted-foreground`, `bg-card`), plus `link`, `success`, `warning`
  and the persona colors. The old `fg`/`bg` aliases, `.surface`, `.eyebrow` and `.bp-*` are gone.
- Forms use `Field`; callouts `Alert`; empty states `Empty`; rows `Item`; waiting `Spinner`.
- Chat uses AI SDK `useChat` with shadcn's `MessageScroller`, `Message`, `Bubble`, `Marker` and `Trace`.
  The separate AI Elements package was folded into shadcn/ui in November 2026.
- Signed-in areas (dashboard, console, studio, workspace, profile, admin, Quasar) share one `Sidebar` shell.
- The cinematic rooms (`.mlai-ds`) keep their palette and fonts: they match their captured films.

## Must not change

Copy and claims, status badges, routes, metadata, server calls, consent and audit wording, static-mode
notices, accessible names used by the tests, and the `check:static` budgets.
