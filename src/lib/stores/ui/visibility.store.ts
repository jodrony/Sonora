import { readable } from "svelte/store";

const getHidden = () =>
  typeof document !== "undefined" ? document.hidden : false;

/**
 * Reactive store reflecting `document.hidden` via `visibilitychange`.
 * Zero polling; defaults to `false` during SSR or non-DOM environments.
 */
export const isDocumentHidden = readable<boolean>(getHidden(), (set) => {
  if (typeof document === "undefined") return;

  const onVisibilityChange = () => set(document.hidden);
  onVisibilityChange();
  document.addEventListener("visibilitychange", onVisibilityChange);

  return () => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
});
