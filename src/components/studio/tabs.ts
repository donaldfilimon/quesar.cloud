export const STUDIO_TABS = ["agents", "interfaces", "artifacts", "projects", "lab", "api"] as const;
export type StudioTab = (typeof STUDIO_TABS)[number];
export const isStudioTab = (value: unknown): value is StudioTab =>
  (STUDIO_TABS as readonly unknown[]).includes(value);
