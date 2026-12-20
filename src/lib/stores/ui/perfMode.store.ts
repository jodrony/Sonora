import { writable, get } from "svelte/store";
import { readLocal, writeLocal } from "#lib/helper/tools/storage";

export type PerfMode = "standard" | "low-power" | "mini";
export type FullPerfMode = Exclude<PerfMode, "mini">;

const STORAGE_KEY = "sonora:perf-mode";
const PREV_STORAGE_KEY = "sonora:perf-mode-prev";

function resolveLastFullMode(): FullPerfMode {
  if (typeof window === "undefined") return "standard";
  const prev = readLocal(PREV_STORAGE_KEY, "standard");
  return prev === "low-power" ? "low-power" : "standard";
}

function resolveInitialMode(): { mode: PerfMode; prev: FullPerfMode } {
  if (typeof window === "undefined") return { mode: "standard", prev: "standard" };
  const prev = resolveLastFullMode();
  const stored = readLocal(STORAGE_KEY, "standard");
  if (stored === "low-power") return { mode: "low-power", prev: "low-power" };
  // Cold-launch safety: never boot straight into "mini" (prevents window size mismatch).
  if (stored === "mini") return { mode: prev, prev };
  return { mode: "standard", prev };
}

function applyAttribute(mode: PerfMode) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-perf-mode", mode);
}

const initial = resolveInitialMode();
applyAttribute(initial.mode);
if (typeof window !== "undefined") {
  writeLocal(STORAGE_KEY, initial.mode);
  writeLocal(PREV_STORAGE_KEY, initial.prev);
}

const perfModeWriter = writable<PerfMode>(initial.mode);
const lastFullModeWriter = writable<FullPerfMode>(initial.prev);

/** Last non-mini mode ("standard" | "low-power"), used when restoring from Mini Player. */
export const lastFullMode = {
  subscribe: lastFullModeWriter.subscribe,
  get: (): FullPerfMode => get(lastFullModeWriter),
};

/**
 * Frontend-only adaptive performance mode ("standard" | "low-power" | "mini").
 * Persisted in localStorage via readLocal/writeLocal with zero IPC.
 */
export const perfMode = {
  subscribe: perfModeWriter.subscribe,

  set(mode: PerfMode) {
    if (mode === "standard" || mode === "low-power") {
      lastFullModeWriter.set(mode);
      writeLocal(PREV_STORAGE_KEY, mode);
    }
    perfModeWriter.set(mode);
    applyAttribute(mode);
    writeLocal(STORAGE_KEY, mode);
  },

  reset() {
    this.set("standard");
  },
};

/**
 * Imperative sync invoked by `miniPlayer.store.ts` when entering or exiting
 * Mini Player mode. Keeps `perfMode` and `miniPlayerActive` in lockstep with
 * zero reactive feedback loops.
 */
export function syncPerfModeFromMini(active: boolean) {
  if (active) {
    const current = get(perfModeWriter);
    if (current === "standard" || current === "low-power") {
      lastFullModeWriter.set(current);
      writeLocal(PREV_STORAGE_KEY, current);
    }
    perfModeWriter.set("mini");
    applyAttribute("mini");
    writeLocal(STORAGE_KEY, "mini");
  } else {
    const restore = get(lastFullModeWriter);
    perfModeWriter.set(restore);
    applyAttribute(restore);
    writeLocal(STORAGE_KEY, restore);
  }
}
