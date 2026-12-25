import { paneIds, type PaneId } from "./places";

/** The page in the address, such as #models. A name that isn't a page leaves things as they are. */
const listeners = new Set<() => void>();
let shown: PaneId = "today";

export function paneInAddress(): PaneId {
  const name = window.location.hash.slice(1);
  shown = name ? (paneIds.find((id) => id === name) ?? shown) : "today";
  return shown;
}

export function watchAddress(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
  };
}

/** Opens a page without scrolling the site to it. Back returns to the one before. */
export function openPane(id: PaneId) {
  if (window.location.hash !== `#${id}`) window.history.pushState(null, "", `#${id}`);
  for (const listener of listeners) listener();
}
