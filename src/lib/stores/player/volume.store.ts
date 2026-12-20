import { writable, get } from "svelte/store";
import { invoke } from "@tauri-apps/api/core";

/** Volume du lecteur (0–100), partagé : glissière, raccourcis et pastille bit-perfect. */
export const volume = writable(80);

const IPC_THROTTLE_MS = 25;
let throttleTimer: ReturnType<typeof setTimeout> | null = null;
let lastSentAt = 0;
let lastSentInt: number | null = null;
let pendingInt: number | null = null;

function sendIpc(valInt: number) {
  lastSentAt = Date.now();
  lastSentInt = valInt;
  pendingInt = null;
  invoke("set_volume", { volume: valInt }).catch((e) => console.error("[volume] réglage :", e));
}

/** Relit le volume du moteur (au démarrage, après une sourdine par raccourci). */
export async function loadVolume(): Promise<void> {
  try {
    const v = await invoke<number>("get_volume");
    const clamped = Math.max(0, Math.min(100, Number.isFinite(v) ? v : 80));
    lastSentInt = Math.round(clamped);
    volume.set(clamped);
  } catch (e) {
    console.error("[volume] lecture :", e);
  }
}

/** Flush exact final volume integer to backend immediately (on settle, pointerup, click, mute). */
export function flushVolume(): void {
  if (throttleTimer) {
    clearTimeout(throttleTimer);
    throttleTimer = null;
  }
  const target = pendingInt ?? Math.round(get(volume));
  const clamped = Math.max(0, Math.min(100, target));
  if (clamped !== lastSentInt) {
    sendIpc(clamped);
  } else {
    pendingInt = null;
  }
}

/**
 * Updates UI store smoothly (0–100 float precision) while coalescing Tauri
 * `set_volume` IPC calls to at most once every ~25ms to prevent audio stutter.
 * Pass `{ immediate: true }` on clicks, mute toggles, or drag release.
 */
export function applyVolume(v: number, opts?: { immediate?: boolean }): void {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));
  volume.set(clamped);

  const intVal = Math.round(clamped);
  pendingInt = intVal;

  if (opts?.immediate) {
    if (throttleTimer) {
      clearTimeout(throttleTimer);
      throttleTimer = null;
    }
    if (intVal !== lastSentInt) sendIpc(intVal);
    else pendingInt = null;
    return;
  }

  const elapsed = Date.now() - lastSentAt;
  if (elapsed >= IPC_THROTTLE_MS) {
    if (throttleTimer) {
      clearTimeout(throttleTimer);
      throttleTimer = null;
    }
    if (intVal !== lastSentInt) sendIpc(intVal);
    else pendingInt = null;
    return;
  }

  if (!throttleTimer) {
    throttleTimer = setTimeout(() => {
      throttleTimer = null;
      if (pendingInt !== null && pendingInt !== lastSentInt) {
        sendIpc(pendingInt);
      }
    }, IPC_THROTTLE_MS - elapsed);
  }
}
