import type { MouseEvent } from "react";

/** Follows a page link in place. A click meant for a new tab or window keeps its own behavior. */
export function openLink(event: MouseEvent, open: () => void) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open();
}
