"use client";

import type { ReactNode } from "react";
import { DemoContext, useStore } from "./use-demo";

export function DemoProvider({ children }: { children: ReactNode }) {
  return <DemoContext value={useStore()}>{children}</DemoContext>;
}
